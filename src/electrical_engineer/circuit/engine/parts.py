"""Every kind of part Circuit Studio knows: its pins, its settings, and how it is written to SPICE.

This table is the one place to add a part. The page reads it from ``GET /api/circuit/parts``.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from electrical_engineer.circuit.engine.models import LIBRARY, Model, find

OPEN, CLOSED = 1e9, 1e-3  # ohms of a switch that is off and on


@dataclass(frozen=True)
class Setting:
    name: str
    label: str
    unit: str = ""
    default: Any = None
    low: float | None = None
    high: float | None = None
    above_zero: bool = False  # zero itself is refused
    kind: str = "number"  # or "choice", "text", "points"
    choices: tuple[str, ...] = ()
    when: tuple[str, tuple[str, ...]] | None = None  # shown only for these values of another setting


@dataclass(frozen=True)
class Kind:
    name: str
    label: str
    group: str
    pins: tuple[str, ...]
    write: Callable[[Writer], None] | None
    settings: tuple[Setting, ...] = ()
    letter: str = ""  # what a new part's label starts with
    carries: tuple[tuple[str, str], ...] = ()  # pin pairs a steady current can flow between; "0" is ground
    holds: tuple[tuple[str, str], ...] = ()  # pin pairs whose voltage the part sets, so they cannot fight
    may_float: tuple[str, ...] = ()  # pins that mean something when left open
    model: str = ""  # the default model name, for parts that have models
    note: str = ""


class Writer:
    """What a part's ``write`` is given: its numbers and nodes, and a place to put SPICE lines."""

    def __init__(self, name: str, numbers: dict[str, Any], nodes: dict[str, str], opened: set[str], ctx: Any) -> None:
        self.name, self.numbers, self.nodes, self.opened, self.ctx = name, numbers, nodes, opened, ctx
        self.model: Model | None = None
        self.model_name = ""
        # pin -> how to find the current into it: (vector, sign), ("ohm", a, b, r), or None for none
        self.currents: dict[str, tuple[Any, ...] | None] = {}

    def __getitem__(self, setting: str) -> Any:
        return self.numbers[setting]

    def el(self, letter: str, suffix: str = "") -> str:
        """An element name starting with the letter SPICE needs."""
        base = self.name + (f"_{suffix}" if suffix else "")
        return base if base[0].upper() == letter else f"{letter}{base}"

    def node(self, suffix: str) -> str:
        return f"{self.name}_{suffix}".lower()

    def line(self, *words: Any) -> None:
        self.ctx.lines.append(" ".join(repr(w) if isinstance(w, float) else str(w) for w in words))

    def sense(self, pin: str) -> str:
        """The pin's node, seen through a zero-volt source that measures the current into the part."""
        if not self.ctx.metered:
            return self.nodes[pin]
        inner, meter = self.node(f"{pin}_in"), f"Vm_{self.name}_{pin}"
        self.line(meter, self.nodes[pin], inner, 0)
        self.currents[pin] = (f"i({meter.lower()})", 1.0)
        return inner

    def through(self, element: str, pin_in: str, pin_out: str) -> None:
        """The element's own branch current runs from one pin to the other."""
        self.currents[pin_in] = (f"i({element.lower()})", 1.0)
        self.currents[pin_out] = (f"i({element.lower()})", -1.0)

    def pair(self, pin: str, other: str) -> tuple[str, str]:
        """Nodes of a two-ended part, its current measured at the first end."""
        inner = self.sense(pin)
        if pin in self.currents:
            vector, sign = self.currents[pin]  # type: ignore[misc]
            self.currents[other] = (vector, -sign)
        return inner, self.nodes[other]

    def add_model(self, name: str, text: str) -> str:
        self.ctx.models.setdefault(name.lower(), f".model {name} {text}")
        return name


def num(v: float) -> str:
    return f"{v:.12g}"


# --- writers -----------------------------------------------------------------------------------


def _resistor(w: Writer) -> None:
    a, b, r, tc = w.nodes["n1"], w.nodes["n2"], w["value"], w["tc1"]
    if r < 1e-3 or tc:
        a, b = w.pair("n1", "n2")
        w.line(w.el("R"), a, b, num(max(r, 1e-6)), *([f"tc1={num(tc)}"] if tc else []))
        return
    w.line(w.el("R"), a, b, num(r))
    # By Ohm's law from the two voltages, so it is independent of the source currents ngspice reports.
    w.currents["n1"] = ("ohm", a, b, r)
    w.currents["n2"] = ("ohm", b, a, r)


def _capacitor(w: Writer) -> None:
    if w["value"] == 0:
        w.currents = {"n1": None, "n2": None}
        return
    a, b = w.pair("n1", "n2")
    w.line(w.el("C"), a, b, num(w["value"]), *([f"IC={num(w['ic'])}"] if w["ic"] is not None else []))


def _inductor(w: Writer) -> None:
    a, b, name = w.nodes["n1"], w.nodes["n2"], w.el("L")
    if w["rser"]:
        inner = w.node("r")
        w.line(f"R{w.name}_ser", a, inner, num(w["rser"]))
        a = inner
    if w["value"] == 0:
        name = f"V{w.name}"
        w.line(name, a, b, 0)
    else:
        w.line(name, a, b, num(w["value"]), *([f"IC={num(w['ic'])}"] if w["ic"] is not None else []))
    w.through(name, "n1", "n2")


def _switch(w: Writer) -> None:
    a, b = w.pair("n1", "n2")
    w.line(w.el("R"), a, b, num(CLOSED if w["value"] >= 0.5 else OPEN))


def _pot(w: Writer) -> None:
    a, b, wiper = w.sense("a"), w.sense("b"), w.sense("w")
    low = max(w["value"] * w["position"], 1e-3)
    w.line(f"R{w.name}_a", a, wiper, num(max(w["value"] - low, 1e-3)))
    w.line(f"R{w.name}_b", wiper, b, num(low))


def source_text(w: Writer) -> str:
    """The value of an independent source, in words both ngspice and LTspice read."""
    wave, parts = w["wave"], ""
    if wave == "dc":
        v = num(w["value"])
        rise = w.ctx.rise
        # From rest the source switches on at t = 0; its width outlasts any run.
        parts = f"PULSE(0 {v} 0 {num(rise)} {num(rise)} 1e9 2e9)" if rise and w["value"] else f"DC {v}"
    elif wave == "sine":
        keys = ("offset", "amplitude", "frequency", "delay", "damping", "phase")
        parts = f"SIN({' '.join(num(w[k]) for k in keys)})"
    elif wave == "pulse":
        period = w["period"]
        width = w["width"] if w["width"] is not None else period / 2
        edge = period / 1000
        up, down = (w[k] if w[k] is not None else edge for k in ("rise", "fall"))
        parts = f"PULSE({num(w['low'])} {num(w['high'])} {num(w['delay'])} {num(up)} {num(down)} {num(width)} {num(period)})"
    elif wave == "triangle":
        half = w["period"] / 2
        parts = f"PULSE({num(w['low'])} {num(w['high'])} {num(w['delay'])} {num(half * (1 - 1e-6))} {num(half * (1 - 1e-6))} {num(half * 2e-6)} {num(w['period'])})"
    elif wave == "pwl":
        parts = f"PWL({' '.join(f'{num(t)} {num(v)}' for t, v in w['points'])})"
    elif wave == "exp":
        keys = ("low", "high", "delay", "tau_rise", "delay2", "tau_fall")
        parts = f"EXP({' '.join(num(w[k]) for k in keys)})"
    elif wave == "fm":
        keys = ("offset", "amplitude", "frequency", "index", "mod_frequency")
        parts = f"SFFM({' '.join(num(w[k]) for k in keys)})"
    elif wave == "noise":
        if w.ctx.ltspice:
            raise PartError("A noise source needs ngspice. LTspice writes it in another way.")
        parts = f"DC 0 TRNOISE({num(w['rms'])} {num(0.5 / w['bandwidth'])} 0 0)"
    size = w.ctx.ac_size(w)
    return parts + (f" AC {num(size)} {num(w['ac_phase'])}" if size else "")


def _am(w: Writer, letter: str, a: str, b: str) -> None:
    """Programs disagree on the order of AM's numbers, so it is written as a formula."""
    tau = 2 * math.pi
    wave = f"(1+{num(w['depth'])}*sin({num(tau * w['mod_frequency'])}*time))*sin({num(tau * w['frequency'])}*time)"
    w.line(f"B{w.name}", a, b, f"{letter}={num(w['offset'])}+{num(w['amplitude'])}*{wave}")


def _source_v(w: Writer) -> None:
    a, b, name = w.nodes["n1"], w.nodes["n2"], w.el("V")
    if w["rser"]:
        inner = w.node("r")
        w.line(f"R{w.name}_ser", a, inner, num(w["rser"]))
        a = inner
    if w["wave"] == "am":
        size = w.ctx.ac_size(w)
        w.line(name, a, w.node("am"), "DC 0" + (f" AC {num(size)} {num(w['ac_phase'])}" if size else ""))
        _am(w, "V", w.node("am"), b)
    else:
        w.line(name, a, b, source_text(w))
    w.through(name, "n1", "n2")


def _source_i(w: Writer) -> None:
    a, b = w.pair("n1", "n2")
    if w["wave"] == "am":
        _am(w, "I", a, b)
    else:
        w.line(w.el("I"), a, b, source_text(w))


def _diode(w: Writer) -> None:
    a, b = w.pair("n1", "n2")
    w.line(w.el("D"), a, b, w.model_name or w.add_model("DMOD", "D(IS=1e-14 N=1)"))


def _zener(w: Writer) -> None:
    a, b = w.pair("n1", "n2")
    name = w.model_name or w.add_model(f"DZ_{w.name}", f"D(IS=1e-14 N=1.1 BV={num(w['value'])} IBV=5m NBV=1)")
    w.line(w.el("D"), a, b, name)


def _bjt(w: Writer) -> None:
    c, b, e = (w.sense(p) for p in ("c", "b", "e"))
    early = f" VAF={num(w['early'])}" if w["early"] else ""
    kind = w.ctx.kind_of(w).upper()
    w.line(w.el("Q"), c, b, e, w.model_name or w.add_model(f"Q_{w.name}", f"{kind}(IS=1e-14 BF={num(w['beta'])}{early})"))


def _mosfet(w: Writer) -> None:
    d, g, s = (w.sense(p) for p in ("d", "g", "s"))
    if w.model_name:
        power = "vdmos(" in w.ctx.model_text(w.model_name)
        w.line(w.el("M"), d, g, s, *([] if power else [s]), w.model_name)
        return
    kind = w.ctx.kind_of(w).upper()
    sign = 1 if kind == "NMOS" else -1
    text = f"{kind}(LEVEL=1 VTO={num(sign * abs(w['vth']))} KP={num(w['kp'])} LAMBDA={num(w['lambda'])})"
    w.line(w.el("M"), d, g, s, s, w.add_model(f"M_{w.name}", text), "W=100u L=100u")


def _jfet(w: Writer) -> None:
    d, g, s = (w.sense(p) for p in ("d", "g", "s"))
    kind, vp = w.ctx.kind_of(w).upper(), abs(w["vp"])
    # In SPICE a JFET's threshold is negative for both channels.
    text = f"{kind}(VTO={num(-vp)} BETA={num(w['idss'] / vp**2)} LAMBDA={num(w['lambda'])})"
    w.line(w.el("J"), d, g, s, w.model_name or w.add_model(f"J_{w.name}", text))


def _half(sign: str, y: str) -> str:
    """The positive (or negative) part of a current, smooth at zero so that small signals pass whole."""
    return f"0.5*({sign}({y})+sqrt(({y})*({y})+1e-12))"


def _rails(w: Writer) -> tuple[str, str]:
    """Supply nodes. A part drawn without supplies gets its own, from its settings."""
    nodes = []
    for pin, setting in (("vp", "supply_high"), ("vn", "supply_low")):
        if pin in w.opened:
            node = w.node(pin)
            w.line(f"V{w.name}_{pin}", node, 0, num(w[setting]))
            w.currents[pin] = None
        else:
            node = w.sense(pin)
        nodes.append(node)
    return nodes[0], nodes[1]


def _output(target: str, rout: float, ilim: float) -> tuple[str, str]:
    """Output stage lines: current comes from one rail or the other, never from nowhere."""
    y = f"{num(ilim)}*tanh(({target}-V(out))/{num(rout * ilim)})"
    return f"B3 vp out I={_half('', y)}", f"B4 out vn I={_half('-', y)}"


def _opamp(w: Writer) -> None:
    if not w.model_name or w.model_name == "ideal":
        name = f"E{w.name}"
        w.line(name, w.nodes["out"], 0, w.nodes["inp"], w.nodes["inn"], num(w["gain"]))
        w.currents = {"inp": None, "inn": None, "vp": None, "vn": None, "out": (f"i({name.lower()})", 1.0)}
        return
    assert w.model is not None or w.model_name == "custom"
    n = dict(w.model.numbers) if w.model else {"gain": w["gain"], "rin": 1e12, "high_drop": 0.05, "low_drop": 0.05, "iq": 1e-3}
    for key in ("gbw", "slew", "rout", "ilim"):
        if w[key] is not None or key not in n:
            n[key] = w[key] if w[key] is not None else {"gbw": 1e6, "slew": 1e6, "rout": 50, "ilim": 30e-3}[key]
    cap = 1e-9
    gm, top = 2 * math.pi * n["gbw"] * cap, n["slew"] * cap
    name = f"OPA_{w.name}" if w["vos"] or w.model is None or any(w[k] is not None for k in ("gbw", "slew", "rout", "ilim")) else f"OPA_{w.model.name}"
    w.ctx.subckt(
        name, "inp inn out vp vn",
        f"RIN inp inn {num(n['rin'])}",
        # One pole; the tanh is the slew rate, because the capacitor can only be charged so fast.
        f"B1 0 x I={num(top)}*tanh({num(gm / top)}*(V(inp)-V(inn)+{num(w['vos'])}))",
        f"R1 x 0 {num(n['gain'] / gm)}",
        f"C1 x 0 {num(cap)}",
        # The output cannot leave the supplies, and recovers at once when it is not asked to.
        f"B2 x 0 I={num(100 * top)}*(max(V(x)-V(vp)+{num(n['high_drop'])},0)+min(V(x)-V(vn)-{num(n['low_drop'])},0))",
        *_output("V(x)", n["rout"], n["ilim"]),
        f"B5 vp vn I={num(n['iq'])}*tanh((V(vp)-V(vn))/2)",
    )  # fmt: skip
    pins = [w.sense(p) for p in ("inp", "inn", "out")]
    w.line(f"X{w.name}", *pins, *_rails(w), name)


def _comparator(w: Writer) -> None:
    name = f"CMP_{w.name}"
    half = w["hysteresis"] / 2
    w.ctx.subckt(
        name, "inp inn out vp vn",
        "RIN inp inn 1e12",
        f"B1 x 0 V=0.5*(1+tanh(1e4*(V(inp)-V(inn)+{num(2 * half)}*(V(y)-0.5))))",
        "R1 x y 1k",
        f"C1 y 0 {num(w['delay'] / math.log(2) / 1e3)}",
        *_output("(V(vn)+(V(vp)-V(vn))*V(y))", 20, 50e-3),
    )  # fmt: skip
    pins = [w.sense(p) for p in ("inp", "inn", "out")]
    w.line(f"X{w.name}", *pins, *_rails(w), name)


def _timer(w: Writer) -> None:
    name = f"NE555_{w.name}" if w["drop"] != 1.35 else "NE555"

    def over(a: str, b: str, steep: str = "200") -> str:
        return f"(0.5*(1+tanh({steep}*({a}-{b}))))"

    low, high = over("V(mid)", "V(trig)"), over("V(thr)", "V(ctrl)")
    on, latch = over("V(reset)-V(gnd)", "0.7", "20"), over("V(q)", "0.5", "20")
    target = f"(V(gnd)+V(z)*max(V(vcc)-V(gnd)-{num(w['drop'])},0))"
    y = f"0.2*tanh(({target}-V(out))/{num(3.5 * 0.2)})"
    w.ctx.subckt(
        name, "gnd trig out reset ctrl thr dis vcc",
        "R1 vcc ctrl 5k", "R2 ctrl mid 5k", "R3 mid gnd 5k",
        "RT trig gnd 1e12", "RH thr gnd 1e12", "RR reset gnd 1e12",
        # The latch: a low trigger sets it, a high threshold clears it, reset wins over both.
        f"B1 x 0 V={on}*({low}+(1-{low})*(1-{high})*{latch})",
        "R4 x q 1k", "C1 q 0 100p",
        f"B2 z 0 V={latch}", "RZ z 0 1meg",
        f"B3 vcc out I={_half('', y)}", f"B4 out gnd I={_half('-', y)}",
        "B5 dis gnd I=(1-V(z))*0.2*tanh((V(dis)-V(gnd))/2)",
        "B6 vcc gnd I=0.003*tanh((V(vcc)-V(gnd))/2)",
    )  # fmt: skip
    if "gnd" in w.opened:
        w.nodes["gnd"] = "0"
    if "reset" in w.opened:
        w.nodes["reset"] = w.nodes["vcc"]
    pins = [w.sense(p) for p in KINDS["timer555"].pins]
    w.line(f"X{w.name}", *pins, name)


def _sw_model(w: Writer, on: float, band: float) -> str:
    text = f"SW(VT={num(on)} VH={num(band)} RON={num(w['ron'])} ROFF={num(w['roff'])})"
    return w.add_model(f"SW_{w.name}", text)


def _switch_v(w: Writer) -> None:
    a, b = w.pair("n1", "n2")
    w.currents |= {"cp": None, "cn": None}
    w.line(w.el("S"), a, b, w.nodes["cp"], w.nodes["cn"], _sw_model(w, w["threshold"], w["hysteresis"]))


def _switch_i(w: Writer) -> None:
    a, b = w.pair("n1", "n2")
    sense = f"V{w.name}_c"
    w.line(sense, w.nodes["cp"], w.nodes["cn"], 0)
    w.through(sense, "cp", "cn")
    text = f"CSW(IT={num(w['threshold'])} IH={num(w['hysteresis'])} RON={num(w['ron'])} ROFF={num(w['roff'])})"
    w.line(w.el("W"), a, b, sense, w.add_model(f"SW_{w.name}", text))


def _switch_t(w: Writer) -> None:
    a, b = w.pair("n1", "n2")
    at, edge = w["at"], max(w["at"] * 1e-6, 1e-9)
    first, then = (1, 0) if w["action"] == "opens" else (0, 1)
    ctl = w.node("ctl")
    start = f"0 {first} {num(at)} {first}" if at else f"0 {first}"
    w.line(f"V{w.name}_ctl", ctl, 0, f"PWL({start} {num(at + edge)} {then})")
    w.line(w.el("S"), a, b, ctl, 0, _sw_model(w, 0.5, 0))


def _relay(w: Writer) -> None:
    coil = f"V{w.name}_coil"
    w.line(coil, w.nodes["coil1"], w.node("coil"), 0)
    w.line(f"R{w.name}_coil", w.node("coil"), w.nodes["coil2"], num(w["coil_r"]))
    w.through(coil, "coil1", "coil2")
    com, no, nc = (w.sense(p) for p in ("com", "no", "nc"))
    mid, half = (w["pull_in"] + w["drop_out"]) / 2, abs(w["pull_in"] - w["drop_out"]) / 2
    low = w.nodes["coil2"]
    w.line(f"S{w.name}_no", com, no, w.node("coil"), low, _sw_model(w, mid, half))
    off = f"SW(VT={num(-mid)} VH={num(half)} RON={num(w['ron'])} ROFF={num(w['roff'])})"
    w.line(f"S{w.name}_nc", com, nc, low, w.node("coil"), w.add_model(f"SWN_{w.name}", off))


def _mutual(w: Writer) -> None:
    names = [w.ctx.inductor(n, w) for n in str(w["pair"]).split()]
    if len(names) < 2 or len(set(names)) < len(names):
        raise PartError(f"{w.name} needs the labels of two different inductors, for example L1 L2.")
    w.line(w.el("K"), *names, num(w["value"]))


def _transformer(w: Writer) -> None:
    first, second = f"L{w.name}_p", f"L{w.name}_s"
    w.line(first, w.nodes["p1"], w.nodes["p2"], num(w["lp"]))
    w.line(second, w.nodes["s1"], w.nodes["s2"], num(w["lp"] * w["value"] ** 2))
    w.line(f"K{w.name}", first, second, num(w["k"]))
    w.through(first, "p1", "p2")
    w.through(second, "s1", "s2")


def _line(w: Writer) -> None:
    a1, b1 = w.sense("a1"), w.sense("b1")
    w.line(w.el("T"), a1, w.nodes["a2"], b1, w.nodes["b2"], f"Z0={num(w['value'])}", f"TD={num(w['delay'])}")
    if w.ctx.metered:
        w.currents["a2"], w.currents["b2"] = ((v, -s) for v, s in (w.currents["a1"], w.currents["b1"]))  # type: ignore[misc]


def _vcvs(w: Writer) -> None:
    name = w.el("E")
    w.line(name, *(w.nodes[p] for p in ("n1", "n2", "cp", "cn")), num(w["value"]))
    w.through(name, "n1", "n2")
    w.currents |= {"cp": None, "cn": None}


def _vccs(w: Writer) -> None:
    a, b = w.pair("n1", "n2")
    w.line(w.el("G"), a, b, w.nodes["cp"], w.nodes["cn"], num(w["value"]))
    w.currents |= {"cp": None, "cn": None}


def _by_current(letter: str) -> Callable[[Writer], None]:
    def write(w: Writer) -> None:
        sense, name = f"V{w.name}_c", w.el(letter)
        w.line(sense, w.nodes["cp"], w.nodes["cn"], 0)
        w.through(sense, "cp", "cn")
        if letter == "H":
            a, b = w.nodes["n1"], w.nodes["n2"]
            w.through(name, "n1", "n2")
        else:
            a, b = w.pair("n1", "n2")
        w.line(name, a, b, sense, num(w["value"]))

    return write


def _behaviour(letter: str) -> Callable[[Writer], None]:
    def write(w: Writer) -> None:
        name = f"B{w.name}"
        text = w.ctx.formula(w["formula"], w)
        if letter == "V":
            w.line(name, w.nodes["n1"], w.nodes["n2"], f"V={text}")
            w.through(name, "n1", "n2")
        else:
            a, b = w.pair("n1", "n2")
            w.line(name, a, b, f"I={text}")

    return write


def _subcircuit(w: Writer) -> None:
    pins = w.ctx.pins_of(w)
    w.line(f"X{w.name}", *(w.sense(p) for p in pins), w.model_name)


class PartError(ValueError):
    """A part cannot be written. The message is for the student."""


# --- the table ---------------------------------------------------------------------------------

_TWO = ("n1", "n2")
_FOUR = ("n1", "n2", "cp", "cn")
_WAVES = ("dc", "sine", "pulse", "triangle", "pwl", "exp", "am", "fm", "noise")


def _source_settings(unit: str) -> tuple[Setting, ...]:
    def on(*waves: str) -> tuple[str, tuple[str, ...]]:
        return ("wave", waves)

    return (
        Setting("value", "Value", unit, 5.0 if unit == "V" else 1e-3, when=on("dc")),
        Setting("wave", "Waveform", default="dc", kind="choice", choices=_WAVES),
        Setting("offset", "Offset", unit, 0.0, when=on("sine", "am", "fm")),
        Setting("amplitude", "Amplitude", unit, 1.0, when=on("sine", "am", "fm")),
        Setting("frequency", "Frequency", "Hz", 1e3, 1e-6, 1e12, when=on("sine", "am", "fm")),
        Setting("phase", "Phase", "deg", 0.0, when=on("sine")),
        Setting("damping", "Damping", "1/s", 0.0, 0.0, when=on("sine")),
        Setting("low", "Low level", unit, 0.0, when=on("pulse", "triangle", "exp")),
        Setting("high", "High level", unit, 5.0 if unit == "V" else 1e-3, when=on("pulse", "triangle", "exp")),
        Setting("period", "Period", "s", 1e-3, 1e-12, 1e6, when=on("pulse", "triangle")),
        Setting("width", "Time at the high level", "s", None, 0.0, when=on("pulse")),
        Setting("rise", "Rise time", "s", None, 0.0, above_zero=True, when=on("pulse")),
        Setting("fall", "Fall time", "s", None, 0.0, above_zero=True, when=on("pulse")),
        Setting("delay", "Delay", "s", 0.0, 0.0, when=on("sine", "pulse", "triangle", "exp")),
        Setting("tau_rise", "Rising time constant", "s", 1e-4, 0.0, above_zero=True, when=on("exp")),
        Setting("delay2", "Time it starts to fall", "s", 1e-3, 0.0, when=on("exp")),
        Setting("tau_fall", "Falling time constant", "s", 1e-4, 0.0, above_zero=True, when=on("exp")),
        Setting("points", "Points", kind="points", default=((0.0, 0.0), (1e-3, 1.0)), when=on("pwl")),
        Setting("mod_frequency", "Modulating frequency", "Hz", 100.0, 1e-6, 1e12, when=on("am", "fm")),
        Setting("depth", "Modulation depth", "", 0.5, 0.0, 10.0, when=on("am")),
        Setting("index", "Modulation index", "", 5.0, 0.0, 1e6, when=on("fm")),
        Setting("rms", "Rms size", unit, 0.1, 0.0, when=on("noise")),
        Setting("bandwidth", "Bandwidth", "Hz", 1e5, 1e-3, 1e12, when=on("noise")),
        Setting("ac", "Size for a frequency sweep", unit, None, 0.0),
        Setting("ac_phase", "Phase for a frequency sweep", "deg", 0.0),
    )


_RON_ROFF = (
    Setting("ron", "On resistance", "ohm", 0.01, 0.0, above_zero=True),
    Setting("roff", "Off resistance", "ohm", OPEN, 0.0, above_zero=True),
)
_RAILS = (
    Setting("supply_high", "Supply used when vp is open", "V", 15.0),
    Setting("supply_low", "Supply used when vn is open", "V", -15.0),
)
_FORMULA = Setting("formula", "Formula", kind="text", default="0")

_ALL = [
    Kind("ground", "Ground", "Wiring", ("n1",), None),
    Kind("junction", "Junction", "Wiring", ("n", "e", "s", "w"), None),
    Kind("label", "Net label", "Wiring", ("n1",), None, (Setting("value", "Name", kind="text", default="out"),),
         note="Nets with the same label are joined. The name gnd or 0 means ground."),
    Kind("resistor", "Resistor", "Basic", _TWO, _resistor,
         (Setting("value", "Resistance", "ohm", 1e3, 0.0, 1e15), Setting("tc1", "Change for each degree", "1/degC", 0.0),
          Setting("tol", "Tolerance", "%", None, 0.0, 99.0)), "R", (_TWO,)),
    Kind("capacitor", "Capacitor", "Basic", _TWO, _capacitor,
         (Setting("value", "Capacitance", "F", 1e-6, 0.0, 1e6), Setting("ic", "Starting voltage", "V"),
          Setting("tol", "Tolerance", "%", None, 0.0, 99.0)), "C"),
    Kind("inductor", "Inductor", "Basic", _TWO, _inductor,
         (Setting("value", "Inductance", "H", 1e-3, 0.0, 1e6), Setting("ic", "Starting current", "A"),
          Setting("rser", "Winding resistance", "ohm", 0.0, 0.0), Setting("tol", "Tolerance", "%", None, 0.0, 99.0)),
         "L", (_TWO,), (_TWO,)),
    Kind("pot", "Potentiometer", "Basic", ("a", "w", "b"), _pot,
         (Setting("value", "Resistance", "ohm", 1e4, 0.0, 1e12, above_zero=True),
          Setting("position", "Wiper position, 0 at b and 1 at a", "", 0.5, 0.0, 1.0)), "RV", (("a", "w"), ("w", "b"))),
    Kind("mutual", "Coupled inductors", "Basic", (), _mutual,
         (Setting("value", "Coupling", "", 0.9, 0.0, 1.0), Setting("pair", "Inductors", kind="text", default="L1 L2")), "K"),
    Kind("transformer", "Transformer", "Basic", ("p1", "p2", "s1", "s2"), _transformer,
         (Setting("value", "Turns ratio, secondary over primary", "", 0.1, 0.0, 1e6, above_zero=True),
          Setting("lp", "Primary inductance", "H", 10.0, 0.0, above_zero=True),
          Setting("k", "Coupling", "", 0.9999, 0.0, 1.0, above_zero=True)), "TX", (("p1", "p2"), ("s1", "s2")), (("p1", "p2"), ("s1", "s2"))),
    Kind("tline", "Transmission line", "Basic", ("a1", "a2", "b1", "b2"), _line,
         (Setting("value", "Impedance", "ohm", 50.0, 0.0, above_zero=True), Setting("delay", "Delay", "s", 1e-8, 0.0, above_zero=True)),
         "T", (("a1", "b1"), ("a2", "b2")), note="Lossless."),
    Kind("source_v", "Voltage source", "Sources", _TWO, _source_v,
         (*_source_settings("V"), Setting("rser", "Series resistance", "ohm", 0.0, 0.0)), "V", (_TWO,), (_TWO,)),
    Kind("source_i", "Current source", "Sources", _TWO, _source_i, _source_settings("A"), "I",
         note="The current flows through the source from n1 to n2."),
    Kind("bsource_v", "Voltage by formula", "Sources", _TWO, _behaviour("V"), (_FORMULA,), "B", (_TWO,), (_TWO,)),
    Kind("bsource_i", "Current by formula", "Sources", _TWO, _behaviour("I"), (_FORMULA,), "B"),
    Kind("vcvs", "Voltage controlled voltage", "Sources", _FOUR, _vcvs, (Setting("value", "Gain", "V/V", 1.0),), "E", (_TWO,), (_TWO,)),
    Kind("vccs", "Voltage controlled current", "Sources", _FOUR, _vccs, (Setting("value", "Transconductance", "A/V", 1e-3),), "G"),
    Kind("cccs", "Current controlled current", "Sources", _FOUR, _by_current("F"), (Setting("value", "Gain", "A/A", 1.0),), "F",
         (("cp", "cn"),), (("cp", "cn"),)),
    Kind("ccvs", "Current controlled voltage", "Sources", _FOUR, _by_current("H"), (Setting("value", "Transresistance", "V/A", 1e3),), "H",
         (_TWO, ("cp", "cn")), (_TWO, ("cp", "cn"))),
    Kind("switch", "Switch", "Switches", _TWO, _switch, (Setting("value", "Closed (1) or open (0)", "", 0.0, 0.0, 1.0),), "SW", (_TWO,)),
    Kind("switch_t", "Timed switch", "Switches", _TWO, _switch_t,
         (Setting("at", "Time", "s", 1e-3, 0.0), Setting("action", "At that time it", default="closes", kind="choice", choices=("closes", "opens")),
          *_RON_ROFF), "SW", (_TWO,)),
    Kind("switch_v", "Voltage controlled switch", "Switches", _FOUR, _switch_v,
         (Setting("threshold", "Switches at", "V", 1.0), Setting("hysteresis", "Hysteresis, either side", "V", 0.0, 0.0), *_RON_ROFF), "S", (_TWO,)),
    Kind("switch_i", "Current controlled switch", "Switches", _FOUR, _switch_i,
         (Setting("threshold", "Switches at", "A", 1e-3), Setting("hysteresis", "Hysteresis, either side", "A", 0.0, 0.0), *_RON_ROFF), "W",
         (_TWO, ("cp", "cn")), (("cp", "cn"),)),
    Kind("relay", "Relay", "Switches", ("coil1", "coil2", "com", "no", "nc"), _relay,
         (Setting("coil_r", "Coil resistance", "ohm", 100.0, 0.0, above_zero=True), Setting("pull_in", "Pulls in at", "V", 3.5, 0.0),
          Setting("drop_out", "Drops out at", "V", 1.0, 0.0), *_RON_ROFF), "K",
         (("coil1", "coil2"), ("com", "no"), ("com", "nc")), may_float=("no", "nc")),
    Kind("diode", "Diode", "Semiconductors", _TWO, _diode, (), "D", (_TWO,), note="n1 is the anode. With no model it is the textbook diode."),
    Kind("schottky", "Schottky diode", "Semiconductors", _TWO, _diode, (), "D", (_TWO,), model="1N5819"),
    Kind("led", "LED", "Semiconductors", _TWO, _diode, (), "D", (_TWO,), model="LED_RED"),
    Kind("zener", "Zener diode", "Semiconductors", _TWO, _zener,
         (Setting("value", "Zener voltage", "V", 5.1, 0.0, 1e4, above_zero=True),), "D", (_TWO,),
         note="n1 is the anode. A model, when chosen, sets the voltage."),
]  # fmt: skip

_BJT_SETTINGS = (
    Setting("beta", "Current gain, when no model is chosen", "", 100.0, 1.0, 1e5),
    Setting("early", "Early voltage, when no model is chosen; 0 for none", "V", 0.0, 0.0),
)
_MOS_SETTINGS = (
    Setting("vth", "Threshold, when no model is chosen", "V", 2.0, 0.0, 100.0),
    Setting("kp", "k' W/L, when no model is chosen", "A/V^2", 2e-3, 0.0, above_zero=True),
    Setting("lambda", "Channel length modulation, when no model is chosen", "1/V", 0.0, 0.0, 10.0),
)
_JFET_SETTINGS = (
    Setting("idss", "Current at zero gate voltage, when no model is chosen", "A", 1e-2, 0.0, above_zero=True),
    Setting("vp", "Pinch-off voltage, when no model is chosen", "V", 2.0, 0.0, 100.0, above_zero=True),
    Setting("lambda", "Channel length modulation, when no model is chosen", "1/V", 0.0, 0.0, 10.0),
)
_CBE, _DGS = ("c", "b", "e"), ("d", "g", "s")
_ALL += [
    Kind("npn", "NPN transistor", "Semiconductors", _CBE, _bjt, _BJT_SETTINGS, "Q", (("c", "e"), ("b", "e"))),
    Kind("pnp", "PNP transistor", "Semiconductors", _CBE, _bjt, _BJT_SETTINGS, "Q", (("c", "e"), ("b", "e"))),
    Kind("nmos", "N-channel MOSFET", "Semiconductors", _DGS, _mosfet, _MOS_SETTINGS, "M", (("d", "s"),)),
    Kind("pmos", "P-channel MOSFET", "Semiconductors", _DGS, _mosfet, _MOS_SETTINGS, "M", (("d", "s"),)),
    Kind("njf", "N-channel JFET", "Semiconductors", _DGS, _jfet, _JFET_SETTINGS, "J", (("d", "s"), ("g", "s"))),
    Kind("pjf", "P-channel JFET", "Semiconductors", _DGS, _jfet, _JFET_SETTINGS, "J", (("d", "s"), ("g", "s"))),
    Kind("opamp", "Op-amp", "Chips", ("inp", "inn", "out", "vp", "vn"), _opamp,
         (Setting("gain", "Open-loop gain", "V/V", 1e6, 1.0, 1e9), Setting("gbw", "Gain-bandwidth", "Hz", None, 1.0, 1e12),
          Setting("slew", "Slew rate", "V/s", None, 1.0, 1e13), Setting("rout", "Output resistance", "ohm", None, 0.0, above_zero=True),
          Setting("ilim", "Largest output current", "A", None, 0.0, above_zero=True), Setting("vos", "Input offset", "V", 0.0, -1.0, 1.0), *_RAILS),
         "U", (("out", "0"),), (("out", "0"),), ("vp", "vn"), model="ideal",
         note="ideal has no limits. custom uses the numbers here. The others are named op-amps, and a number here replaces theirs."),
    Kind("comparator", "Comparator", "Chips", ("inp", "inn", "out", "vp", "vn"), _comparator,
         (Setting("hysteresis", "Hysteresis, in all", "V", 0.0, 0.0), Setting("delay", "Delay", "s", 1e-7, 0.0, above_zero=True), *_RAILS),
         "U", (("out", "0"), ("vp", "vn")), may_float=("vp", "vn"), note="Push-pull output, to either supply."),
    Kind("timer555", "555 timer", "Chips", ("gnd", "trig", "out", "reset", "ctrl", "thr", "dis", "vcc"), _timer,
         (Setting("drop", "Output high, below the supply", "V", 1.35, 0.0, 5.0),), "U",
         (("vcc", "ctrl"), ("ctrl", "gnd"), ("trig", "gnd"), ("thr", "gnd"), ("reset", "gnd"), ("out", "gnd"), ("dis", "gnd")),
         may_float=("gnd", "reset", "ctrl", "dis"), note="Bipolar kind (NE555): the output high stays below the supply. Set the drop to 0 for a CMOS one."),
    Kind("subcircuit", "Pasted part", "Chips", (), _subcircuit, (), "X", note="Takes its pins from the .subckt you paste into the circuit's models."),
]  # fmt: skip

KINDS: dict[str, Kind] = {k.name: k for k in _ALL}
# The SPICE model types each kind of part accepts.
MODEL_TYPES = {
    "diode": ("d",), "schottky": ("d",), "led": ("d",), "zener": ("d",), "npn": ("npn",), "pnp": ("pnp",),
    "nmos": ("nmos", "vdmos"), "pmos": ("pmos", "vdmos"), "njf": ("njf",), "pjf": ("pjf",),
}  # fmt: skip
_SHARED = {"diode": ("diode", "schottky", "led", "zener")}


def library_model(kind: str, name: str) -> Model | None:
    model = find(name)
    if model is None or model.family not in _SHARED.get(kind, (kind,)):
        return None
    return model


def describe() -> dict[str, Any]:
    """The table for the page: what can be placed, its settings, and the models it can take."""

    def setting(s: Setting) -> dict[str, Any]:
        out: dict[str, Any] = {"name": s.name, "label": s.label, "unit": s.unit, "kind": s.kind, "default": s.default}
        out |= {"low": s.low, "high": s.high, "above_zero": s.above_zero, "choices": list(s.choices)}
        return out | {"when": {s.when[0]: list(s.when[1])} if s.when else None}

    def models(k: Kind) -> list[dict[str, str]]:
        own = [{"name": "ideal", "label": "No limits"}, {"name": "custom", "label": "Your numbers"}] if k.name == "opamp" else []
        fits = [m for m in LIBRARY.values() if m.family == k.name]
        return own + [{"name": m.name, "label": m.label, "source": m.source, "guess": m.guess} for m in fits]

    return {
        "parts": [
            {
                "type": k.name, "label": k.label, "group": k.group, "letter": k.letter, "pins": list(k.pins),
                "may_float": list(k.may_float), "settings": [setting(s) for s in k.settings],
                "models": models(k), "model": k.model, "takes_pasted_models": k.name in MODEL_TYPES or k.name == "subcircuit", "note": k.note,
            }
            for k in _ALL
        ]
    }  # fmt: skip
