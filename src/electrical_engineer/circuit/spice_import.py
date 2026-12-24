"""Read a SPICE netlist (.cir, .net, .sp) or an LTspice schematic (.asc) into Arc's circuit graph.

``import_circuit`` returns two things: a drawing Circuit Studio can open, and a cleaned copy of the
file's own netlist that a simulator can run. Arc's drawing knows resistors, capacitors, inductors,
steady sources, plain diodes and ground. Anything else is reported by name and line, and the netlist
still carries it.

The file is untrusted. It is never opened by a simulator as it stands: the netlist is rebuilt from
statements on an allowlist, no other file is read, and no simulator command is passed on.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from decimal import Decimal
from pathlib import PurePath
from typing import Any

from electrical_engineer.circuit.graph import MAX_EDGES, MAX_NODES
from electrical_engineer.circuit.import_layout import (
    Part,
    Point,
    Wire,
    auto_place,
    build_graph,
    fits,
    matches,
)

EXTENSIONS = (".cir", ".net", ".sp", ".asc")
MAX_BYTES = 1_000_000
MAX_STATEMENTS = 2_000


class CircuitImportError(ValueError):
    """The file cannot be read at all. The message is written for the student."""


@dataclass(frozen=True)
class Statement:
    line: int
    text: str


@dataclass
class Source:
    """What a file holds, before Arc decides what it can draw."""

    statements: list[Statement]
    issues: list[dict[str, Any]] = field(default_factory=list)
    notes: list[dict[str, Any]] = field(default_factory=list)
    runnable: bool = True
    # Only for a drawing:
    pins: dict[int, tuple[Point, Point]] = field(default_factory=dict)  # by statement line
    wires: list[Wire] = field(default_factory=list)
    grounds: list[Point] = field(default_factory=list)
    labels: dict[str, list[Point]] = field(default_factory=dict)
    is_drawing: bool = False
    unknown_symbols: bool = False  # their pins are unknown, so a loose end may belong to one
    arc_made: bool = False


def _item(line: int, name: str, message: str) -> dict[str, Any]:
    return {"line": line, "name": name[:40], "message": message[:400]}


# --- text -----------------------------------------------------------------------------------------


def decode(data: bytes) -> str:
    """LTspice writes UTF-16 or an 8-bit code page depending on version; ngspice files are UTF-8."""
    if data[:2] in (b"\xff\xfe", b"\xfe\xff"):
        encoding = "utf-16"
    elif data[1:2] == b"\0":
        encoding = "utf-16-le"
    elif data[:1] == b"\0":
        encoding = "utf-16-be"
    else:
        encoding = "utf-8-sig"
    try:
        text = data.decode(encoding)
    except UnicodeDecodeError:
        text = data.decode("latin-1")
    if re.search(r"[\x00-\x08\x0e-\x1f]", text):
        raise CircuitImportError("This is not a text file, so it is not a SPICE netlist or an LTspice schematic.")
    return text


def join_lines(lines: list[tuple[int, str]]) -> list[Statement]:
    """Drop comments and join ``+`` continuation lines onto the line they continue."""
    out: list[tuple[int, list[str]]] = []
    for number, raw in lines:
        text = re.split(r";|\s//|\s\$(?=\s|$)", raw, maxsplit=1)[0].strip()
        if not text or text.startswith("*"):
            continue
        if text.startswith("+") and out:
            out[-1][1].append(text[1:].strip())
        else:
            out.append((number, [text]))
        if len(out) > MAX_STATEMENTS:
            raise CircuitImportError(f"This file has more than {MAX_STATEMENTS} lines of circuit, too many to import.")
    return [Statement(number, " ".join(pieces)) for number, pieces in out]


# --- numbers --------------------------------------------------------------------------------------

_SCALES = {
    "meg": "1e6", "mil": "25.4e-6", "t": "1e12", "g": "1e9", "k": "1e3", "m": "1e-3",
    "u": "1e-6", "n": "1e-9", "p": "1e-12", "f": "1e-15",
}  # fmt: skip
_SUFFIX = "meg|mil|[tgkmunpf]"
# Both micro signs, both ohm signs, and the mark LTspice puts in names like R\u00a7Load.
_MU = str.maketrans({"\u00b5": "u", "\u03bc": "u", "\u2126": "", "\u03a9": "", "\u00a7": "_"})


def parse_value(token: str) -> float | None:
    """A plain SPICE number in base units, or None. ``M`` is milli and ``MEG`` is mega."""
    text = token.strip().translate(_MU).lower()
    if len(text) > 40:
        return None
    # 4k7 and 4R7: the letter stands where the decimal point would be.
    m = re.fullmatch(r"([+-]?\d+)(meg|[tgkmunpfr])(\d+)[a-z]*", text)
    if m:
        number, suffix = f"{m[1]}.{m[3]}", m[2]
    else:
        m = re.fullmatch(rf"([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d{{1,3}})?)({_SUFFIX})?([a-z]*)", text)
        # A bare "a" is atto to ngspice and amperes to LTspice, so it is not ours to choose.
        if not m or (not m[2] and m[3][:1] == "a"):
            return None
        number, suffix = m[1], m[2] or ""
    value = float(Decimal(number) * Decimal(_SCALES.get(suffix, "1")))
    return value if value - value == 0 else None


def _split_decimal(text: str) -> str:
    """Rewrite 4k7 as 4.7k: ngspice reads 4k7 as 4k."""
    text = re.sub(r"(?<![\w.])(\d+)(meg|[tgkmunpf])(\d+)(?![\w.])", r"\1.\3\2", text, flags=re.IGNORECASE)
    return re.sub(r"(?<![\w.])(\d+)r(\d+)(?![\w.])", r"\1.\2", text, flags=re.IGNORECASE)


_KEY = r"([A-Za-z_]\w*)\s*=\s*(\{[^}]*\}|'[^']*'|\"[^\"]*\"|[^\s,]+)"


@dataclass
class Params:
    values: dict[str, float] = field(default_factory=dict)
    formulas: set[str] = field(default_factory=set)

    def read(self, text: str) -> None:
        body = text.split(None, 1)[1] if " " in text else ""
        pairs = re.findall(_KEY, body)
        if not pairs and len(body.split()) == 2:
            pairs = [tuple(body.split())]
        whole = not re.sub(_KEY, "", body).strip(" ,") or "=" not in body
        for name, raw in pairs:
            key, value = name.lower(), parse_value(raw.strip("{}'"))
            if value is None or not whole or self.values.get(key, value) != value:
                self.formulas.add(key)
            else:
                self.values[key] = value

    def resolve(self, token: str) -> float | None:
        inner = token.strip("{}'").strip()
        value = parse_value(inner)
        if value is None and inner != token and inner.lower() not in self.formulas:
            value = self.values.get(inner.lower())
        return value


# --- parts ----------------------------------------------------------------------------------------

_DRAWN = {
    "r": ("resistor", "ohm", "resistor"),
    "c": ("capacitor", "F", "capacitor"),
    "l": ("inductor", "H", "inductor"),
    "v": ("source_v", "V", "voltage source"),
    "i": ("source_i", "A", "current source"),
    "d": ("diode", "", "diode"),
}
_NOT_DRAWN = {
    "x": "a subcircuit",
    "q": "a bipolar transistor",
    "m": "a MOSFET",
    "j": "a JFET",
    "z": "a MESFET or IGBT",
    "b": "a behavioural source (a formula)",
    "e": "a voltage-controlled voltage source",
    "g": "a voltage-controlled current source",
    "f": "a current-controlled current source",
    "h": "a current-controlled voltage source",
    "k": "a coupling between inductors",
    "s": "a voltage-controlled switch",
    "w": "a current-controlled switch",
    "t": "a transmission line",
    "o": "a lossy transmission line",
    "a": "a special function block",
}
_NODE_COUNT = {"x": -1, "a": -1, "q": 3, "j": 3, "z": 3, "b": 2, "f": 2, "h": 2, "w": 2, "k": 0}  # the rest have 4
_HARMLESS = {"tol", "pwr", "mfg", "type", "pn", "irms", "ipk", "vrated"}  # ratings, not behaviour
_WAVES = r"(pulse|sine?|exp|pwl|sffm|am|trnoise|trrandom|wavefile|external|table|tbl)\b"
_STOCK_DIODE = {"is": 1e-14, "n": 1.0}  # netlist.compile_netlist()'s DMOD, also SPICE's defaults


def _net(name: str) -> str:
    low = name.lower()
    return "0" if low == "gnd" else low


def _safe_name(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9_]", "_", name)


def _is_stock_diode(model: str, models: dict[str, tuple[str, str]]) -> bool:
    kind, body = models.get(model.lower(), ("d", "") if model.lower() == "d" else ("", ""))
    settings = {k.lower(): parse_value(v) for k, v in re.findall(_KEY, body.replace(")", " "))}
    rest = re.sub(_KEY, "", body.replace(")", " ")).strip(" (,")
    return kind == "d" and not rest and all(_STOCK_DIODE.get(k) == v for k, v in settings.items())


class _Reader:
    """Turns statements into parts, and says in plain words what it could not use."""

    def __init__(self, source: Source) -> None:
        self.src = source
        self.issues = source.issues
        self.notes = source.notes
        self.params = Params()
        self.models: dict[str, tuple[str, str]] = {}
        self.parts: list[Part] = []
        self.exact: dict[int, str] = {}  # statement line -> the same part written plainly
        self.nets: dict[str, list[tuple[int, str]]] = {}  # net -> pins on it, drawn or not

    def element(self, st: Statement) -> None:
        tokens = st.text.split()
        name, letter = tokens[0], tokens[0][0].lower()
        if letter not in _DRAWN:
            what = _NOT_DRAWN.get(letter, "a kind of part Arc does not know")
            self.issues.append(_item(st.line, name, f"{name} is {what}. Arc's drawing has no such part, so it is left out."))
            plain = [t for t in tokens[1:] if "=" not in t and t.lower() != "params:"]
            for node in plain[: _NODE_COUNT.get(letter, 4)]:
                self.nets.setdefault(_net(node), []).append((st.line, name))
            return
        kind, unit, word = _DRAWN[letter]
        if len(tokens) < 3 or re.search(r"[(){}=,]", tokens[1] + tokens[2]):
            self.issues.append(_item(st.line, name, f"Arc could not read this line for {name}, so the part is left out."))
            self.src.runnable = False
            return
        nodes = (_net(tokens[1]), _net(tokens[2]))
        rest = " ".join(tokens[3:])
        before = len(self.issues)
        if kind == "diode":
            value: float | None = 1.0
            self._diode(st, name, rest)
        elif letter in "vi":
            value = self._source(st, name, word, rest)
        else:
            value = self._passive(st, name, word, letter, rest)
        ref = _safe_name(name)
        part = Part(ref, kind, unit, nodes, value, st.line, self.src.pins.get(st.line))
        part.id = ref.lower()
        if any(p.id == part.id for p in self.parts):
            self.issues.append(_item(st.line, name, f"There are two parts called {name}. Rename one in the original file."))
            self.src.runnable = False
            part.id = f"{part.id}_{st.line}"
        self.parts.append(part)
        for node in nodes:
            self.nets.setdefault(node, []).append((st.line, name))
        if kind != "diode" and value is not None and len(self.issues) == before:
            self.exact[st.line] = f"{ref} {tokens[1]} {tokens[2]} {value!r}"

    def _unread(self, st: Statement, name: str, word: str, token: str) -> None:
        inner = token.strip("{}'").lower()
        if not token:
            why = f"The {word} {name} has no value in the file"
        elif inner in self.params.formulas or token[0] in "{'":
            why = f"The value of {name} is {token}, which is not a plain number in this file"
        elif re.fullmatch(r"[\d.+-]+a\w*", inner):
            why = f"SPICE programs disagree about what {token} means for {name}. Write the number alone"
        else:
            why = f"Arc cannot read {token} as the value of {name}"
        self.issues.append(_item(st.line, name, f"{why}. It is drawn without a value; type one in before you run the drawing."))

    def _extras(self, st: Statement, name: str, word: str, extras: list[str]) -> None:
        if extras:
            listed = " ".join(extras)[:80]
            self.issues.append(
                _item(st.line, name, f"{name} also has {listed}. Arc's {word} has no such setting, so the drawing ignores it.")
            )

    def _passive(self, st: Statement, name: str, word: str, letter: str, rest: str) -> float | None:
        keys = re.findall(_KEY, rest)
        plain = re.sub(_KEY, " ", rest).split()
        if not plain:
            plain = [v for k, v in keys if k.lower() == letter][:1]
            keys = [(k, v) for k, v in keys if k.lower() != letter]
        extras = plain[1:] + [f"{k}={v}" for k, v in keys if k.lower() not in _HARMLESS]
        token = plain[0] if plain else ""
        value = self.params.resolve(token) if token else None
        if value is None:
            self._unread(st, name, word, token)
        elif letter == "c" and re.fullmatch(r"[\d.]+f(arads?)?", token.lower()):
            self.notes.append(_item(st.line, name, f"{token} means femtofarads in SPICE, so {name} is {value:g} F."))
        self._extras(st, name, word, extras)
        return value

    def _source(self, st: Statement, name: str, word: str, rest: str) -> float | None:
        step = re.fullmatch(r"PULSE\(0 (\S+) 0 1n 1n 1(?:e9)?\)", rest)
        if step and self.src.arc_made:  # Arc writes its own steady source this way for a transient run
            return parse_value(step[1])
        wave = re.search(rf"(?<![\w=]){_WAVES}.*", rest, re.IGNORECASE)
        if wave:
            self.issues.append(
                _item(
                    st.line,
                    name,
                    f"{name} is a changing source, {wave[0][:60]}. Arc's {word} holds one steady value, "
                    "so it is drawn without one; type one in, or run the original file.",
                )
            )
            return None
        ac = re.search(r"(?<!\w)ac(\s+(?:[\d.+-]\S*|\{[^}]*\})){0,2}(?=\s|$)", rest, re.IGNORECASE)
        if ac:
            rest = rest[: ac.start()] + rest[ac.end() :]
        keys = re.findall(_KEY, rest)
        plain = [t for t in re.sub(_KEY, " ", rest).split() if t.lower() != "dc"]
        token = plain[0] if plain else ""
        if ac:
            also = "" if token else " It is drawn without a value."
            self.issues.append(
                _item(st.line, name, f"{name} has an AC setting ({ac[0].strip()}) for frequency runs. Arc's {word} has none.{also}")
            )
        value = self.params.resolve(token) if token else None
        if value is None and (token or not ac):
            self._unread(st, name, word, token)
        self._extras(st, name, word, plain[1:] + [f"{k}={v}" for k, v in keys])
        return value

    def _diode(self, st: Statement, name: str, rest: str) -> None:
        tokens = rest.split()
        model = tokens[0] if tokens else "D"
        if not _is_stock_diode(model, self.models):
            missing = "" if model.lower() in self.models else ", which this file does not define"
            self.issues.append(
                _item(
                    st.line,
                    name,
                    f"{name} uses the diode model {model}{missing}. Arc draws its own plain diode instead, "
                    "so the drawing will not give the same numbers.",
                )
            )
        self._extras(st, name, "diode", tokens[1:])


# --- the netlist a simulator may run --------------------------------------------------------------

_RUN_KINDS = ("tran", "ac", "dc", "op")
_KEPT_DOTS = {"param", "params", "model", "subckt", "ends", "ic", "nodeset", "temp", "global", "func", "options", "option"}
_QUIET_DOTS = {"end", "backanno", "title"}
_OUTPUT_DOTS = {"save", "print", "plot", "probe", "meas", "measure", "four", "wave"}
_MODEL_KINDS = {
    "r", "c", "l", "d", "npn", "pnp", "lpnp", "nmos", "pmos", "vdmos", "njf", "pjf", "nmf", "pmf", "sw", "csw", "urc", "ltra",
}  # fmt: skip
# ngspice's A devices and unlisted model kinds can read files and start programs.
_KEPT_PARTS = set("rclvidqmjzbefghkswtox")
# Where each part names its model or subcircuit, counted in words.
_MODEL_AT = {"d": (3,), "q": (4, 5), "j": (4,), "z": (4,), "m": (5, 4), "s": (5,), "w": (4,), "o": (5,)}


def _unsafe(text: str) -> bool:
    return bool(re.search(r'[\\"`]|[^\x20-\x7e]|\b(wave)?file\s*=|\bwavefile\b', text, re.IGNORECASE))


_TRAN_OPTIONS = {"uic", "startup", "steady", "nodiscard", "step"}


def _run_line(text: str) -> str:
    """Bring an analysis line to the form both programs accept. LTspice also takes ``.tran 10m``."""
    words = text.split()
    if words[0].lower() != ".tran":
        return text
    options = [w.lower() for w in words[1:] if w.lower() == "uic"]
    numbers = [w for w in words[1:] if w.lower() not in _TRAN_OPTIONS]
    if not numbers or any(parse_value(w) is None for w in numbers):
        return text
    stop = parse_value(numbers[0 if len(numbers) == 1 else 1]) or 0.0
    step = parse_value(numbers[0]) if len(numbers) > 1 else 0.0
    return " ".join([".tran", f"{step or stop / 1000:g}", f"{stop:g}", *numbers[2:4], *options])


def _model(text: str) -> tuple[str, str, str]:
    """``.model NAME KIND(settings)`` as (name, kind, settings)."""
    m = re.match(r"\.model\s+(\S+)\s+([^\s(]+)\s*(.*)$", text, re.IGNORECASE)
    return (m[1].lower(), m[2].lower(), m[3]) if m else ("", "", "")


def _split_top(statements: list[Statement], notes: list[dict[str, Any]]) -> tuple[list[Statement], list[Statement]]:
    """(top-level statements, subcircuit bodies), with .control blocks and text after .end removed."""
    top: list[Statement] = []
    inner: list[Statement] = []
    depth, control = 0, 0
    for i, st in enumerate(statements):
        word = st.text.split()[0].lower()
        if control:
            control = 0 if word == ".endc" else control
        elif word == ".control":
            control = st.line
            notes.append(_item(st.line, ".control", "Commands from an imported file are never run, so this block is left out."))
        elif word == ".end":
            if i + 1 < len(statements):
                notes.append(_item(statements[i + 1].line, ".end", "Lines after .end are not part of the circuit."))
            break
        elif word == ".subckt" or depth:
            depth += (word == ".subckt") - (word == ".ends")
            inner.append(st)
        else:
            top.append(st)
    return top, inner


def _clean_netlist(title: str, top: list[Statement], inner: list[Statement], reader: _Reader) -> tuple[str, str, bool]:
    """(netlist, analysis, runnable). Only allowlisted statements get in, one per line."""
    notes, ok = reader.notes, reader.src.runnable
    subckts = {st.text.split()[1].lower() for st in inner if re.match(r"\.subckt\s+\S", st.text, re.IGNORECASE)}
    lines: list[str] = []
    runs: dict[str, tuple[int, str]] = {}
    for st, is_top in [(s, True) for s in top] + [(s, False) for s in inner]:
        text = st.text.translate(_MU)
        words = text.split()
        first = words[0].lower()
        if first.startswith("."):
            word = first[1:]
            if word in _QUIET_DOTS:
                continue
            if word in _RUN_KINDS and is_top and not _unsafe(text):
                runs.setdefault(word, (st.line, _run_line(_split_decimal(text))))
                ignored = [w for w in words[1:] if w.lower() in _TRAN_OPTIONS - {"uic"}]
                if ignored and word == "tran":
                    notes.append(_item(st.line, first, f"The option {ignored[0]} only exists in LTspice, so it is left out."))
            elif word in {"include", "inc", "lib"}:
                notes.append(_item(st.line, first, "Arc does not open other files, so nothing from this one is used."))
            elif word in _OUTPUT_DOTS:
                notes.append(_item(st.line, first, "Arc picks what to show itself, so this line is not used."))
            elif word == "step":
                notes.append(_item(st.line, first, "Arc runs one set of values, not a sweep of a parameter."))
            elif word not in _KEPT_DOTS or _unsafe(text) or (word == "model" and _model(text)[1] not in _MODEL_KINDS):
                notes.append(_item(st.line, first, "Arc does not pass this line to a simulator."))
                ok = ok and word != "model"
            else:
                lines.append(_split_decimal(text) if word.startswith("param") else text)
            continue
        name, letter = words[0], first[0]
        if letter not in _KEPT_PARTS or _unsafe(text):
            notes.append(_item(st.line, name, f"Arc does not pass {name} to a simulator, so the original cannot be run here."))
            ok = False
            continue
        wanted = [words[i].lower() for i in _MODEL_AT.get(letter, ()) if i < len(words)]
        if letter == "x":
            plain = [w for w in words[1:] if "=" not in w and w.lower() != "params:"]
            wanted = [plain[-1].lower()] if plain else []
        known = subckts if letter == "x" else set(reader.models)
        if wanted and not known & set(wanted):
            if letter == "d" and wanted == ["d"]:
                lines.append(".model D D")
                reader.models["d"] = ("d", "")
            else:
                what = "subcircuit" if letter == "x" else "model"
                notes.append(
                    _item(st.line, name, f"{name} needs the {what} {wanted[0]}, which is not in this file, so the original cannot be run here.")
                )
                ok = False
        if is_top and st.line in reader.exact:
            lines.append(reader.exact[st.line].translate(_MU))
        elif letter in "rclvi":
            lines.append(" ".join(words[:3] + [_split_decimal(" ".join(words[3:]))]).strip())
        else:
            lines.append(text)
    analysis = next((k for k in _RUN_KINDS if k in runs), "op")
    for word, (line, _) in runs.items():
        if word != analysis:
            notes.append(_item(line, f".{word}", f"Arc runs one analysis at a time and uses .{analysis} here."))
    ok = ok and any(not line.startswith(".") for line in lines)
    body = [f"* {title}", *lines, runs.get(analysis, (0, ".op"))[1], ".end"]
    return "\n".join(body) + "\n", analysis, ok


# --- the import -----------------------------------------------------------------------------------


def _read_netlist(text: str) -> Source:
    rows = list(enumerate(text.splitlines(), start=1))
    source = Source(join_lines(rows[1:]))
    source.arc_made = bool(rows) and rows[0][1].strip() == "* arc.circuit.v1"
    title = rows[0][1].strip() if rows else ""
    words = title.split()
    # SPICE always takes line 1 as the title. Say so when it looks like it was meant as a part.
    if words and (title[0] == "." or (title[0].lower() in _DRAWN and len(words) in (4, 5) and parse_value(words[-1]) is not None)):
        source.notes.append(_item(1, "title", f"SPICE reads line 1 as a title, so '{title[:60]}' is not part of the circuit."))
    return source


def _draw(reader: _Reader) -> tuple[dict[str, Any] | None, str]:
    """(graph, layout): the file's own drawing when it has one that fits, else a generated layout."""
    src, parts = reader.src, reader.parts
    if not parts:
        return None, ""
    too_big = f"Arc's drawing holds {MAX_NODES} parts and joints and {MAX_EDGES} wires. This circuit needs more, so it is not drawn."
    if len(parts) > MAX_NODES:
        reader.issues.append(_item(0, "size", too_big))
        return None, ""
    if src.is_drawing and all(p.pins for p in parts):
        graph = build_graph(parts, src.wires, src.grounds, src.labels)
        if fits(graph) and matches(graph, parts):
            return graph, "drawing"
    wires, ground = auto_place(parts)
    graph = build_graph(parts, wires, [], {}, star_ground=ground)
    if not matches(graph, parts):  # never seen; refuse a wrong drawing rather than show it
        reader.issues.append(_item(0, "drawing", "Arc could not draw this circuit correctly, so it is not drawn."))
        return None, ""
    if not fits(graph):
        reader.issues.append(_item(0, "size", too_big))
        return None, ""
    return graph, "generated"


def import_circuit(data: bytes, filename: str) -> dict[str, Any]:
    """Read one file. Raises ``CircuitImportError`` when there is nothing usable in it.

    ``complete`` says the drawing is electrically the same circuit; if not, ``issues`` says why.
    ``runnable`` says ``netlist`` can be run as it is; ``notes`` lists lines that were set aside.
    """
    name = PurePath(filename.replace("\\", "/")).name
    suffix = PurePath(name).suffix.lower()
    if suffix not in EXTENSIONS:
        raise CircuitImportError(f"Arc imports {', '.join(EXTENSIONS)} files. This one is called {name[:60] or 'nothing'}.")
    if len(data) > MAX_BYTES:
        raise CircuitImportError(f"This file is larger than {MAX_BYTES // 1_000_000} MB, too big for a circuit file.")
    text = decode(data)
    if suffix == ".asc":
        from electrical_engineer.circuit.asc_import import read_schematic

        source = read_schematic(text)
    else:
        source = _read_netlist(text)

    reader = _Reader(source)
    top, inner = _split_top(source.statements, source.notes)
    for st in top:
        word = st.text.split()[0].lower()
        if word in {".param", ".params"}:
            reader.params.read(st.text)
        elif word == ".model" and _model(st.text)[0]:
            model, kind, settings = _model(st.text)
            reader.models[model] = (kind, settings)
    for st in inner:
        if _model(st.text)[0]:
            reader.models.setdefault(_model(st.text)[0], _model(st.text)[1:])
    for st in top:
        if not st.text.startswith("."):
            reader.element(st)
    if not reader.nets and not source.issues:
        raise CircuitImportError("There are no parts in this file.")

    if "0" not in reader.nets:
        source.issues.append(_item(0, "ground", "Nothing is connected to ground (node 0), so no simulator can run it."))
        source.runnable = False
    for net, pins in reader.nets.items():
        if len(pins) == 1 and net != "0" and not source.unknown_symbols:
            line, part = pins[0]
            source.issues.append(_item(line, part, f"One end of {part} is not connected to anything (node {net})."))
    title = re.sub(r"[^\w.\- ]", "_", name, flags=re.ASCII)[:80]
    netlist, analysis, runnable = _clean_netlist(f"Imported by Arc from {title}", top, inner, reader)
    graph, layout = _draw(reader)
    by_line = {"key": lambda i: i["line"]}
    return {
        "ok": True,
        "name": name,
        "format": "ltspice-schematic" if source.is_drawing else "netlist",
        "graph": graph,
        "layout": layout,
        "complete": graph is not None and not source.issues,
        "issues": sorted(source.issues, **by_line),
        "notes": sorted(source.notes, **by_line),
        "netlist": netlist,
        "analysis": analysis,
        "runnable": runnable,
    }
