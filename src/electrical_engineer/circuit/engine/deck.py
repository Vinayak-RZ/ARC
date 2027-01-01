"""Write a drawing and an analysis as a netlist, and remember where each current is measured."""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Any

from electrical_engineer.circuit.engine import formula, timing
from electrical_engineer.circuit.engine.parts import PartError, Writer, library_model, num
from electrical_engineer.circuit.engine.schematic import CircuitError, Parameters, Part, Problem, Schematic, numbers
from electrical_engineer.circuit.values import ValueText, parse_value

KINDS = ("op", "tran", "ac", "dc", "noise", "tf")
MOST_SWEEP_POINTS = 20_000
_EXACT = ".options reltol=1e-4 abstol=1e-12 vntol=1e-7"
# A second try for a circuit that does not converge: looser limits and a method that damps.
SAFER = ".options reltol=2e-3 abstol=1e-10 vntol=1e-5 gmin=1e-10 method=gear maxord=2 itl1=500 itl2=200 itl4=100"
SAFER_WORDS = "looser tolerances, a small leak across every junction and a damped method"


def bad(message: str, fix: str = "", code: str = "bad_analysis", parts: list[str] | None = None) -> CircuitError:
    return CircuitError(Problem(code, message, fix, parts or []))


@dataclass
class Analysis:
    """What to run, every number worked out."""

    kind: str
    card: str
    begin: str = ""  # "rest" or "steady", for a run in time
    rise: float = 0.0  # how fast steady sources switch on, when they start from rest
    stop: float = 0.0
    start: float = 0.0
    chosen: dict[str, Any] = field(default_factory=dict)  # what Arc picked because the student did not say
    source: Part | None = None  # the input of a transfer function or a noise run
    sweep: list[Part] = field(default_factory=list)
    notes: list[Problem] = field(default_factory=list)


@dataclass
class Deck:
    text: str
    currents: dict[str, dict[str, tuple[Any, ...] | None]]  # part id -> pin -> where its current is


class _Context:
    def __init__(self, s: Schematic, values: dict[str, dict[str, Any]], analysis: Analysis, parameters: Parameters, *, metered: bool, ltspice: bool) -> None:
        self.s, self.values, self.analysis, self.parameters = s, values, analysis, parameters
        self.metered, self.ltspice = metered, ltspice
        self.rise = analysis.rise if analysis.begin == "rest" else 0.0
        self.lines: list[str] = []
        self.models: dict[str, str] = {}
        self.blocks: dict[str, str] = {}
        self.by_label = {p.label.lower(): p for p in s.parts}
        self.by_id = {p.id: p for p in s.parts}

    def kind_of(self, w: Writer) -> str:
        return self.by_label[w.name.lower()].type

    def pins_of(self, w: Writer) -> tuple[str, ...]:
        return self.s.pins(self.by_label[w.name.lower()])

    def model_text(self, name: str) -> str:
        return self.models.get(name.lower(), "").lower()

    def subckt(self, name: str, pins: str, *lines: str) -> None:
        self.blocks.setdefault(name.lower(), "\n".join([f".subckt {name} {pins}", *lines, ".ends"]))

    def ac_size(self, w: Writer) -> float | None:
        if self.analysis.kind not in {"ac", "noise"}:
            return w["ac"]
        part = self.by_label[w.name.lower()]
        if self.analysis.source is not None:
            return 1.0 if part is self.analysis.source else None
        return w["ac"]

    def inductor(self, name: str, w: Writer) -> str:
        part = self.by_label.get(name.lower()) or self.by_id.get(name)
        if part is None or part.type != "inductor" or not self.values[part.id]["value"]:
            raise PartError(f"{w.name} couples {name[:20]}, which is not an inductor in this circuit.")
        return Writer(part.label, {}, {}, set(), self).el("L")

    def formula(self, text: str, w: Writer) -> str:
        """A student's formula with its nets, currents and parameters put in."""

        def name(n: str) -> str:
            return repr(self.parameters(n))

        def signal(kind: str, *names: str) -> str:
            if kind == "P":
                raise formula.FormulaError("A source cannot use the power of a part. Multiply a voltage by a current.")
            if kind == "V":
                nets = [self.net(n) for n in names]
                return f"V({nets[0]},{nets[1]})" if len(nets) > 1 and nets[1] != "0" else f"V({nets[0]})" if nets[0] != "0" else "0"
            part = self.by_label.get(names[0].lower())
            if part is None or part.type not in {"source_v", "inductor"}:
                raise formula.FormulaError(f"I({names[0][:20]}) cannot be used in a source. Put a 0 V source in that wire and use its current.")
            return f"I({Writer(part.label, {}, {}, set(), self).el('V' if part.type == 'source_v' else 'L')})"

        try:
            return formula.to_spice(formula.parse(text), name, signal, ltspice=self.ltspice)
        except formula.FormulaError as exc:
            raise PartError(f"{w.name}: {exc}") from exc

    def net(self, name: str) -> str:
        low = name.lower()
        if low in {"0", "gnd"}:
            return "0"
        for net in self.s.members:
            if net.lower() == low:
                return net
        label, _, pin = name.partition(".")
        part = self.by_label.get(label.lower())
        if part and pin.lower() in self.s.pins(part):
            return self.s.net(part, pin.lower())
        nets = ", ".join(n for n in self.s.members if n != "0")
        raise formula.FormulaError(f"There is no net called {name[:20]}. The nets are {nets[:200]}.")


def work_out(s: Schematic, parameters: Parameters, changes: dict[tuple[str, str], Any] | None = None) -> dict[str, dict[str, Any]]:
    """Every part's settings as numbers. ``changes`` replaces settings by (part id, name) for one step."""
    out = {}
    for part in s.parts:
        mine = {k: v for (pid, k), v in (changes or {}).items() if pid == part.id}
        given = Part(part.id, part.kind, part.label, {**part.given, **mine}, part.model) if mine else part
        out[part.id] = numbers(given, parameters)
    return out


def write(
    s: Schematic, values: dict[str, dict[str, Any]], analysis: Analysis, parameters: Parameters, *,
    temperature: float | None = None, metered: bool = True, ltspice: bool = False, options: str = _EXACT,
    ties: tuple[str, ...] = (), models: dict[str, str] | None = None,
) -> Deck:  # fmt: skip
    """``metered`` adds the zero-volt sources that measure currents; the netlist a student saves has none."""
    ctx = _Context(s, values, analysis, parameters, metered=metered, ltspice=ltspice)
    currents: dict[str, dict[str, tuple[Any, ...] | None]] = {}
    for part in s.parts:
        nodes = {p: s.net(part, p) for p in s.pins(part)}
        w = Writer(part.label, values[part.id], nodes, s.opened(part), ctx)
        _choose_model(part, w, ctx, (models or {}).get(part.id, part.model))
        try:
            assert part.kind.write is not None
            part.kind.write(w)
        except PartError as exc:
            raise CircuitError(Problem("bad_value", str(exc), parts=[part.id])) from exc
        currents[part.id] = w.currents
    for i, net in enumerate(ties):
        ctx.lines.append(f"Rtie{i} {net} 0 1e9")
    lines = ["* Arc Circuit Studio", *ctx.lines, *ctx.models.values(), *ctx.blocks.values(), options]
    if temperature is not None:
        lines.append(f".temp {num(temperature)}")
    return Deck("\n".join([*(line for line in lines if line), *analysis.card.splitlines(), ".end"]) + "\n", currents)


def _choose_model(part: Part, w: Writer, ctx: _Context, chosen: str) -> None:
    name = chosen or part.kind.model
    if not name:
        return
    low = name.lower()
    pasted = ctx.s.pasted.get(low)
    if pasted:
        w.model_name = pasted.name
        if pasted.type == "subckt":
            for item in ctx.s.pasted.values():  # it may use the others
                (ctx.blocks if item.type == "subckt" else ctx.models).setdefault(item.name.lower(), item.text)
        else:
            ctx.models.setdefault(low, pasted.text)
    elif part.type == "opamp" and low in {"ideal", "custom"}:
        w.model_name = low
    else:
        found = library_model(part.type, name)
        if found is None:
            raise CircuitError(Problem("unknown_model", f"{part.label}: Arc has no {part.kind.label.lower()} model called {name[:30]}.",
                                       "Choose one from the list, or paste its .model text.", [part.id]))  # fmt: skip
        w.model, w.model_name = found, found.name
        if found.text:
            ctx.models.setdefault(found.name.lower(), f".model {found.name} {found.text}")


# --- the analysis ------------------------------------------------------------------------------


def _value(ask: dict[str, Any], key: str, default: float | None = None, *, above: float | None = None, what: str = "") -> float | None:
    typed = ask.get(key)
    if typed is None or typed == "":
        return default
    what = what or key.replace("_", " ")
    try:
        value = parse_value(typed)
    except ValueText as exc:
        raise bad(f"{what[:1].upper()}{what[1:]}: {exc}") from exc
    if above is not None and value <= above:
        raise bad(f"{what[:1].upper()}{what[1:]} must be more than {above:g}.")
    return value


def _part(s: Schematic, name: Any, types: tuple[str, ...], what: str) -> Part:
    low = str(name or "").strip().lower()
    for part in s.parts:
        if low in {part.label.lower(), part.id.lower()}:
            if part.type in types:
                return part
            raise bad(f"{part.label} is not a source, so it cannot be {what}.", parts=[part.id])
    sources = [p.label for p in s.parts if p.type in types]
    if not sources:
        raise bad(f"There is no source to be {what}.", "Add a voltage source.")
    if not low:
        raise bad(f"Say which source is {what}: {', '.join(sources[:10])}.")
    raise bad(f"There is no source called {str(name)[:20]}. The sources are {', '.join(sources[:10])}.")


_SOURCES = ("source_v", "source_i")


def _points(ask: dict[str, Any], default: int) -> int:
    n = _value(ask, "points", default, above=0)
    assert n is not None
    if n > MOST_SWEEP_POINTS:
        raise bad(f"That is {n:g} points. Arc runs up to {MOST_SWEEP_POINTS}.", "Ask for fewer points.")
    return int(n)


def _sweep(s: Schematic, ask: dict[str, Any], default_points: int) -> tuple[Part, str, int]:
    part = _part(s, ask.get("source"), _SOURCES, "the one to sweep")
    low, high = _value(ask, "from", 0.0), _value(ask, "to")
    if high is None or high == low:
        raise bad("A sweep needs two different ends: from and to.", parts=[part.id])
    assert low is not None
    step = _value(ask, "step")
    points = _points(ask, default_points)
    if step:
        points = int(round(abs(high - low) / abs(step))) + 1
        if points > MOST_SWEEP_POINTS:
            raise bad(f"That step gives {points} points. Arc runs up to {MOST_SWEEP_POINTS}.", "Use a larger step.")
    if points < 2:
        raise bad("A sweep needs at least 2 points.")
    return part, f"{num(low)} {num(high)} {num((high - low) / (points - 1))}", points


def output_nets(s: Schematic, text: Any, parameters: Parameters) -> tuple[str, str]:
    """``V(out)`` or ``V(a, b)`` or a net's name as a pair of nets."""
    ctx = _Context(s, {}, Analysis("op", ""), parameters, metered=False, ltspice=False)
    typed = str(text or "").strip()
    if not typed:
        raise bad("Say which voltage is the output, for example V(out).")
    try:
        tree = formula.parse(typed if re.fullmatch(r"(?i)v\s*\(.*\)", typed) else f"V({typed})")
        if tree[0] != "signal" or tree[1] != "V":
            raise bad("The output must be a voltage, for example V(out).")
        nets = [ctx.net(n) for n in tree[2:]]
    except formula.FormulaError as exc:
        raise bad(str(exc)) from exc
    return nets[0], nets[1] if len(nets) > 1 else "0"


def plan(s: Schematic, values: dict[str, dict[str, Any]], ask: Any, parameters: Parameters) -> Analysis:
    """Read the request and choose what it leaves open."""
    ask = {"kind": ask} if isinstance(ask, str) else ask if isinstance(ask, dict) else {"kind": "tran"}
    kind = str(ask.get("kind") or "tran").lower()
    if kind not in KINDS:
        raise bad(f"Arc has no analysis called {kind[:20]!r}. It has {', '.join(KINDS)}.")
    if kind == "op":
        return Analysis("op", ".op")
    if kind == "tran":
        return _plan_tran(s, values, ask)
    if kind == "dc":
        part, card, points = _sweep(s, ask, 101)
        out = Analysis("dc", "", sweep=[part])
        second = ask.get("second")
        more = ""
        if second:
            if not isinstance(second, dict):
                raise bad("The second sweep must say its source, from and to.")
            other, more, lines = _sweep(s, second, 5)
            if other is part:
                raise bad(f"Both sweeps are of {part.label}. Choose two different sources.", parts=[part.id])
            if points * lines > MOST_SWEEP_POINTS:
                raise bad(f"That is {points * lines} points in all. Arc runs up to {MOST_SWEEP_POINTS}.", "Use fewer.")
            out.sweep.append(other)
            more = f" {_source_element(other)} {more}"
        for each in out.sweep:
            if values[each.id]["wave"] == "am":
                raise bad(f"{each.label} is an AM source, which cannot be swept.", "Make it a steady source first.", parts=[each.id])
        out.card = f".dc {_source_element(part)} {card}{more}"
        return out
    if kind in {"ac", "noise"}:
        return _plan_frequency(s, values, ask, kind, parameters)
    source = _part(s, ask.get("input") or _only_source(s), _SOURCES, "the input")
    a, b = output_nets(s, ask.get("output"), parameters)
    return Analysis("tf", f".tf V({a}{f',{b}' if b != '0' else ''}) {_source_element(source)}", source=source)


def _source_element(part: Part) -> str:
    return Writer(part.label, {}, {}, set(), None).el("V" if part.type == "source_v" else "I")


def _only_source(s: Schematic) -> str:
    """The input when there is just one it could be: a changing source, or the only source there is."""
    sources = [p for p in s.parts if p.type in _SOURCES]
    changing = [p for p in sources if str(p.given.get("wave") or "dc") != "dc" or p.given.get("ac") not in (None, "", 0)]
    for some in (changing, sources):
        if len(some) == 1:
            return some[0].label
    return ""


def _plan_tran(s: Schematic, values: dict[str, dict[str, Any]], ask: dict[str, Any]) -> Analysis:
    stop = _value(ask, "stop", above=0, what="the run length")
    out = Analysis("tran", "")
    if stop is None:
        stop, why = timing.choose_stop(s, values)
        out.chosen |= {"stop": stop, "stop_because": why}
    start = _value(ask, "start", 0.0) or 0.0
    if start < 0 or start >= stop:
        raise bad("The start of the record must be between 0 and the end of the run.")
    step = _value(ask, "max_step", above=0, what="the longest step")
    if step is None:
        step = timing.choose_step(s, values, stop)
        out.chosen["max_step"] = step
    elif stop / step > timing.MOST_STEPS * 4:
        raise bad(f"That is {stop / step:.0f} steps. Arc runs up to {timing.MOST_STEPS * 4}.", "Use a longer step or a shorter run.")
    begin = str(ask.get("begin") or "auto").lower()
    if begin not in {"auto", "rest", "steady"}:
        raise bad("begin must be auto, rest or steady.")
    if begin == "auto":
        moving = any(v.get("wave", "dc") != "dc" or p.type == "switch_t" for p, v in ((p, values[p.id]) for p in s.parts))
        given = any(v.get("ic") is not None for v in values.values())
        begin = "rest" if given or not moving else "steady"
        out.chosen["begin"] = begin
    elif begin == "steady" and any(v.get("ic") is not None for v in values.values()):
        out.notes.append(Problem("start_ignored", "Starting voltages and currents are not used when the run begins from the steady state.",
                                 "Begin from rest to use them.", level="warning"))  # fmt: skip
    out.begin, out.stop, out.start, out.rise = begin, stop, start, step / 1000
    out.card = f".tran {num(step)} {num(stop)} {num(start)} {num(step)}{' uic' if begin == 'rest' else ''}"
    return out


def _plan_frequency(s: Schematic, values: dict[str, dict[str, Any]], ask: dict[str, Any], kind: str, parameters: Parameters) -> Analysis:
    out = Analysis(kind, "")
    low, high = _value(ask, "from", above=0, what="the lowest frequency"), _value(ask, "to", above=0, what="the highest frequency")
    if low is None or high is None:
        auto = timing.choose_band(s, values)
        low, high = low or min(auto[0], (high or math.inf) / 10), high or max(auto[1], (low or 0) * 10)
        out.chosen |= {"from": low, "to": high}
    if high < low:
        raise bad("The highest frequency is below the lowest.")
    linear = str(ask.get("scale") or "log").lower() == "linear"
    points = _points(ask, 200 if linear else 40)
    total = points if linear else points * max(1.0, math.log10(high / low))
    if total > MOST_SWEEP_POINTS:
        raise bad(f"That is {total:.0f} points. Arc runs up to {MOST_SWEEP_POINTS}.", "Ask for fewer points in each decade.")
    span = f"{'lin' if linear or high == low else 'dec'} {1 if high == low else points} {num(low)} {num(high)}"
    sized = [p for p in s.parts if p.type in _SOURCES and values[p.id]["ac"]]
    if ask.get("input") or kind == "noise" or not sized:
        out.source = _part(s, ask.get("input") or _only_source(s) or (sized[0].label if len(sized) == 1 else ""), _SOURCES, "the input")
        if not ask.get("input"):
            unit = "V" if out.source.type == "source_v" else "A"
            out.notes.append(Problem("input_chosen", f"{out.source.label} is the input, with a size of 1 {unit}, so a result is also the gain.", level="note",
                                     parts=[out.source.id]))  # fmt: skip
            out.chosen["input"] = out.source.label
    if kind == "ac":
        out.card = f".ac {span}"
        return out
    a, b = output_nets(s, ask.get("output"), parameters)
    assert out.source is not None
    out.card = f".noise V({a}{f',{b}' if b != '0' else ''}) {_source_element(out.source)} {span}"
    return out
