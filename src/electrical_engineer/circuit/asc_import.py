"""Read an LTspice schematic (.asc): symbols, wires and flags back into named connections.

The file stores where each symbol sits and how it is turned, not where its pins are, so the pin
positions of LTspice's own two-ended symbols are listed here. Other symbols are reported by name.
"""

from __future__ import annotations

import re

from electrical_engineer.circuit.import_layout import Point, UnionFind, segments
from electrical_engineer.circuit.spice_import import CircuitImportError, Source, _item, join_lines

MAX_WIRES = 1_000
MAX_SYMBOLS = 300
_LIMIT = 1_000_000  # no real sheet reaches this coordinate

_TALL = ((16, 16), (16, 96))
_SHORT = ((16, 0), (16, 64))
_SOURCE = ((0, 16), (0, 96))
# symbol -> (netlist letter, pin 1, pin 2), upright. Pin 1 is the + end or the anode.
_SYMBOLS: dict[str, tuple[str, tuple[Point, Point]]] = {
    **dict.fromkeys(("res", "res2", "misc/europeanresistor"), ("R", _TALL)),
    **dict.fromkeys(("cap", "polcap", "misc/europeancap", "misc/europeanpolcap"), ("C", _SHORT)),
    **dict.fromkeys(("ind", "ind2"), ("L", _TALL)),
    **dict.fromkeys(("voltage", "misc/battery"), ("V", _SOURCE)),
    "current": ("I", ((0, 0), (0, 80))),
    **dict.fromkeys(("diode", "zener", "schottky", "led", "varactor"), ("D", _SHORT)),
}
# y points down. R turns clockwise; M turns, then mirrors left to right.
_TURNS = {
    "R0": lambda x, y: (x, y),
    "R90": lambda x, y: (-y, x),
    "R180": lambda x, y: (-x, -y),
    "R270": lambda x, y: (y, -x),
    "M0": lambda x, y: (-x, y),
    "M90": lambda x, y: (y, x),
    "M180": lambda x, y: (x, -y),
    "M270": lambda x, y: (-y, -x),
}


def _ints(words: list[str], line: int) -> list[int]:
    try:
        values = [int(w) for w in words]
    except ValueError:
        values = [_LIMIT + 1]
    if any(abs(v) > _LIMIT for v in values):
        raise CircuitImportError(f"Line {line} of this schematic is damaged: a position is not a sensible number.")
    return values


def read_schematic(text: str) -> Source:
    rows = text.splitlines()
    if not rows or not rows[0].lower().startswith("version"):
        raise CircuitImportError("This .asc file is not an LTspice schematic: it does not start with 'Version'.")
    src = Source([], is_drawing=True)
    symbols: list[tuple[int, str, int, int, str, dict[str, str]]] = []
    directives: list[tuple[int, str]] = []
    flags: list[tuple[str, Point]] = []
    for number, row in enumerate(rows, start=1):
        words = row.split()
        key = words[0].upper() if words else ""
        if key == "WIRE" and len(words) == 5:
            x1, y1, x2, y2 = _ints(words[1:], number)
            src.wires.append(((x1, y1), (x2, y2)))
        elif key == "FLAG" and len(words) >= 4:
            x, y = _ints(words[1:3], number)
            flags.append(("0" if words[3].lower() == "gnd" else words[3].lower(), (x, y)))
        elif key == "SYMBOL" and len(words) >= 5:
            x, y = _ints(words[-3:-1], number)
            symbols.append((number, " ".join(words[1:-3]), x, y, words[-1].upper(), {}))
        elif key == "SYMATTR" and len(words) >= 2 and symbols:
            value = row.split(None, 2)[2].strip() if len(words) > 2 else ""
            symbols[-1][5][words[1].lower()] = "" if value == '""' else value
        elif key == "TEXT" and len(words) >= 6 and row.split(None, 5)[5].startswith("!"):
            # "\n" is written out as two characters inside one TEXT line.
            directives += [(number, part) for part in row.split(None, 5)[5][1:].split("\\n")]
        elif key in {"WIRE", "FLAG", "SYMBOL"}:
            raise CircuitImportError(f"Line {number} of this schematic is damaged: '{row[:60]}'.")
        if len(src.wires) > MAX_WIRES or len(symbols) > MAX_SYMBOLS:
            raise CircuitImportError(f"This schematic has more than {MAX_WIRES} wires or {MAX_SYMBOLS} symbols, too many to import.")

    placed: list[tuple[int, str, str, tuple[Point, Point]]] = []  # line, name, rest of the statement, pins
    for number, symbol, x, y, turn, attrs in symbols:
        known = _SYMBOLS.get(symbol.lower().replace("\\", "/"))
        name = attrs.get("instname") or symbol
        prefix = attrs.get("prefix", "")[:1].upper()
        if known is None or turn not in _TURNS or (prefix and prefix != known[0]):
            src.issues.append(
                _item(
                    number,
                    name,
                    f"{name} uses the symbol {symbol}, which Arc does not know, so it is left out. To run this circuit, "
                    "save its netlist in LTspice (View, SPICE Netlist) and import that file.",
                )
            )
            src.runnable, src.unknown_symbols = False, True
            continue
        letter, upright = known
        name = re.sub(r"\s", "_", name)
        if name[0].upper() != letter:  # SPICE tells parts apart by their first letter
            name = f"{letter}_{name}"
        pins = tuple((x + dx, y + dy) for dx, dy in (_TURNS[turn](*p) for p in upright))
        value = attrs.get("value", "D" if letter == "D" else "")
        rest = " ".join(v for v in (value, *(attrs.get(k, "") for k in ("value2", "spiceline", "spiceline2"))) if v)
        placed.append((number, name, rest, pins))  # type: ignore[arg-type]

    points = {p for w in src.wires for p in w} | {p for _, p in flags} | {p for row in placed for p in row[3]}
    nets = UnionFind()
    for a, b in segments(points, src.wires):
        nets.union(a, b)
    for label, p in flags:
        nets.union(p, ("label", label))
        if label == "0":
            src.grounds.append(p)
        else:
            src.labels.setdefault(label, []).append(p)
    names = {nets.find(("label", label)): label for label in sorted({f[0] for f in flags}, reverse=True)}
    taken, count = set(names.values()), 0
    for number, name, rest, pins in placed:
        ends = []
        for pin in pins:
            root = nets.find(pin)
            while root not in names:
                count += 1
                if f"n{count:03d}" not in taken:
                    names[root] = f"n{count:03d}"
            ends.append(names[root])
        src.pins[number] = pins
        # Through join_lines so a ";" in a value is a comment here as it is in a netlist.
        src.statements += join_lines([(number, f"{name} {ends[0]} {ends[1]} {rest}")])
    src.statements += join_lines(directives)
    return src
