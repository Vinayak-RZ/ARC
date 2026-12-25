"""The drawing of each solved problem: circuits, block diagrams and one-line diagrams.

Every builder takes the problem as it was given and returns one panel: parts at grid positions and
wires between named terminals. The browser routes the wires (``ui/src/studio-engine/geometry``) and
cannot draw a connection that is not listed here, so what is listed must be the real circuit.
A value is printed only when the problem gives it. What the problem asks for is marked ``unknown``.
"""

from __future__ import annotations

import itertools
import math
from typing import Any

from electrical_engineer.engines.solvers.forms import as_given

Part = dict[str, Any]
Panel = dict[str, Any]
Problem = dict[str, Any]


def _part(pid: str, kind: str, x: float, y: float, label: str = "", value: str | None = None, **more: Any) -> Part:
    part: Part = {"id": pid, "type": kind, "at": [x, y], "label": label}
    if value:
        part["value"] = value
    return part | more


def _nets(*nets: str) -> list[dict[str, Any]]:
    """Each string is one net: its terminals, joined in the order given."""
    wires = []
    for net in nets:
        ends = net.split()
        wires += [{"from": a, "to": b} for a, b in itertools.pairwise(ends)]
    return wires


def _arrows(*nets: str) -> list[dict[str, Any]]:
    return [w | {"arrow": True} for w in _nets(*nets)]


def _panel(parts: list[Part], wires: list[dict[str, Any]], kind: str = "schematic", title: str = "") -> Panel:
    return {"kind": kind, "title": title, "components": parts, "wires": wires}


def number(problem: Problem, *keys: str) -> float | None:
    for key in keys:
        raw = problem.get(key)
        if isinstance(raw, (int, float)) and not isinstance(raw, bool):
            return float(raw)
    return None


def _given(problem: Problem, unit: str, *keys: str) -> str | None:
    value = number(problem, *keys)
    return None if value is None else as_given(value, unit)


# --- circuits ---------------------------------------------------------------------------------


def divider(p: Problem) -> Panel:
    return _panel(
        [
            _part("v", "vsource", 0, 2, "Vin", _given(p, "V", "vin")),
            _part("r1", "resistor", 3, 1, "R1", _given(p, "Ω", "r1"), rot=90),
            _part("r2", "resistor", 3, 3, "R2", _given(p, "Ω", "r2"), rot=90, side="left"),
            _part("g", "ground", 1.5, 4),
            _part("out", "terminal", 5, 2, "Vout", unknown=True),
            _part("ref", "terminal", 5, 4, "−"),
        ],
        _nets("v.p r1.a", "r1.b r2.a out.a", "v.n g.a r2.b ref.a"),
    )


def series_rlc(p: Problem) -> Panel:
    return _panel(
        [
            _part("v", "vsource", 0, 2, "Vin", _given(p, "V", "v_step", "vin")),
            _part("r", "resistor", 2, 0, "R", _given(p, "Ω", "r_ohm", "r")),
            _part("l", "inductor", 5, 0, "L", _given(p, "H", "l_h", "l")),
            _part("c", "capacitor", 7, 2, "C", _given(p, "F", "c_f", "c"), rot=90),
            _part("g", "ground", 3.5, 4),
        ],
        _nets("v.p r.a", "r.b l.a", "l.b c.a", "c.b g.a v.n"),
    )


def dc_motor(p: Problem) -> Panel:
    torque = _given(p, "N·m", "t_load_nm", "load_torque")
    return _panel(
        [
            _part("v", "vsource", 0, 2, "V", _given(p, "V", "v_dc", "voltage")),
            _part("ra", "resistor", 2, 0, "Ra", _given(p, "Ω", "ra_ohm", "armature_r")),
            _part("m", "meter", 4, 2, "Motor" + (f"\nload {torque}" if torque else ""), mark="M", rot=90),
            _part("g", "ground", 2, 4),
        ],
        _nets("v.p ra.a", "ra.b m.a", "m.b g.a v.n"),
    )


def thevenin(p: Problem) -> Panel:
    port_b = str(p.get("port_b") or "0")
    return _panel(
        [
            _part("v", "vsource", 0, 2, "Vth", unknown=True),
            _part("r", "resistor", 2, 0, "Rth", unknown=True),
            _part("a", "terminal", 4, 0, f"Node {p['port_a']}" if p.get("port_a") else "A"),
            _part("b", "terminal", 4, 4, "Ground" if port_b == "0" else f"Node {port_b}"),
        ],
        _nets("v.p r.a", "r.b a.a", "v.n b.a"),
    )


def two_port(p: Problem) -> Panel:
    given = str(p.get("from_set") or "").upper()
    return _panel(
        [
            _part("n", "twoport", 4, 2, mark=f"[{given}]" if given else "Two-port"),
            _part("a", "terminal", 1, 1, "V1, I1 in"),
            _part("b", "terminal", 1, 3, "−"),
            _part("c", "terminal", 7, 1, "V2, I2 in"),
            _part("d", "terminal", 7, 3, "−"),
        ],
        _nets("a.a n.p1", "b.a n.p2", "n.s1 c.a", "n.s2 d.a"),
    )


def _bridge(arms: dict[str, tuple[list[Part], str]], middle: Part, source: Part) -> Panel:
    """Four arms between two rails, with ``middle`` across. An arm is its parts and its inner nets."""
    parts = [source, middle]
    nets = []
    for part_list, inner in arms.values():
        parts += part_list
        nets += [n for n in inner.split("; ") if n]
    first, last = ({k: a[0][0]["id"] for k, a in arms.items()}, {k: a[0][-1]["id"] for k, a in arms.items()})
    nets += [
        f"{source['id']}.p {first['tl']}.a {first['tr']}.a",
        f"{last['tl']}.b {middle['id']}.a {first['bl']}.a",
        f"{last['tr']}.b {middle['id']}.b {first['br']}.a",
        f"{source['id']}.n {last['bl']}.b {last['br']}.b",
    ]
    return _panel(parts, _nets(*nets))


def bridge(p: Problem) -> Panel:
    """R1 faces the unknown arm and R2 faces R3, so balance is R1·Rx = R2·R3, as the solver has it.

    Schering names its arms the other way: the unknown faces R4 ∥ C4 and C2 faces R3.
    """
    kind = str(p.get("bridge") or "wheatstone")

    def r(name: str, x: float, y: float, **more: Any) -> Part:
        return _part(name, "resistor", x, y, name.upper(), _given(p, "Ω", name), rot=90, **more)

    ac = kind != "wheatstone"
    f_hz = _given(p, "Hz", "f_hz") if kind == "schering" else None
    source = _part("v", "acsource" if ac else "vsource", -1 if kind == "maxwell" else 0, 4, f"AC, {f_hz}" if f_hz else "AC" if ac else "Vs", side="left")
    detector = _part("d", "meter", 6, 4, "Detector", mark="D", side="above")
    if kind == "maxwell":
        c1 = _part("c1", "capacitor", 2, 1.5, "C1", _given(p, "F", "c1"), rot=90, side="left")
        arms = {
            "tl": ([c1, r("r1", 4, 1.5, side="right")], "r1.a c1.a; r1.b c1.b"),
            "tr": ([r("r2", 8, 1.5)], ""),
            "bl": ([r("r3", 4, 7.5, side="left")], ""),
            "br": (
                [
                    _part("lx", "inductor", 8, 5.5, "Lx", unknown=True, rot=90),
                    _part("rx", "resistor", 8, 7.5, "Rx", unknown=True, rot=90),
                ],
                "lx.b rx.a",
            ),
        }
    elif kind == "schering":
        c4 = _part("c4", "capacitor", 10.5, 6.5, "C4", _given(p, "F", "c4"), rot=90)
        arms = {
            "tl": (
                [
                    _part("cx", "capacitor", 4, 0.5, "Cx", unknown=True, rot=90),
                    _part("rx", "resistor", 4, 2.5, "Rx", unknown=True, rot=90),
                ],
                "cx.b rx.a",
            ),
            "tr": ([_part("c2", "capacitor", 8, 1.5, "C2", _given(p, "F", "c2"), rot=90)], ""),
            "bl": ([r("r3", 4, 6.5, side="left")], ""),
            "br": ([r("r4", 8, 6.5, side="left"), c4], "r4.a c4.a; r4.b c4.b"),
        }
    else:
        arms = {
            "tl": ([r("r1", 4, 2, side="left")], ""),
            "tr": ([r("r2", 8, 2)], ""),
            "bl": ([r("r3", 4, 6, side="left")], ""),
            "br": ([_part("rx", "resistor", 8, 6, "Rx", unknown=True, rot=90)], ""),
        }
    return _bridge(arms, detector, source)


def meter_range(p: Problem) -> Panel:
    movement = _part("m", "meter", 4, 0, "Full scale", _given(p, "A", "im_fs"), mark="A")
    if p.get("kind") == "voltmeter_multiplier":
        volts = _given(p, "V", "v_range")
        return _panel(
            [
                _part("hi", "terminal", 0, 0, f"{volts} +" if volts else "V +"),
                _part("lo", "terminal", 0, 4, "−"),
                _part("rs", "resistor", 2.5, 0, "Rs", unknown=True),
                movement | {"at": [5.5, 0]},
                _part("rm", "resistor", 7.5, 2, "Rm", _given(p, "Ω", "rm"), rot=90),
            ],
            _nets("hi.a rs.a", "rs.b m.a", "m.b rm.a", "rm.b lo.a"),
        )
    return _panel(
        [
            _part("in", "terminal", 0, 0, "I", _given(p, "A", "i_range")),
            _part("back", "terminal", 10, 0),
            movement,
            _part("rm", "resistor", 7, 0, "Rm", _given(p, "Ω", "rm")),
            _part("rsh", "resistor", 5.5, 2, "Rsh", unknown=True, side="below"),
        ],
        _nets("in.a m.a rsh.a", "m.b rm.a", "rm.b back.a", "rm.b rsh.b"),
    )


def transformer(p: Problem) -> Panel:
    """Shunt branch on the side of the open-circuit test, series branch on the side of the short-circuit test."""
    from electrical_engineer.engines.solvers.machines import SPECS
    from electrical_engineer.engines.solvers.spec import build_kwargs

    spec = SPECS["transformer_oc_sc"]
    try:
        out = spec.fn(**build_kwargs(spec, p))
    except (KeyError, TypeError, ValueError):
        out = {}

    def ohm(key: str) -> str | None:
        value = out.get(key)
        return f"{value:.4g} Ω" if value is not None and math.isfinite(value) else None

    return _panel(
        [
            _part("a", "terminal", 0, 1, "LV", _given(p, "V", "v_lv"), side="above"),
            _part("b", "terminal", 0, 3),
            _part("r0", "resistor", 2, 2, "R0", ohm("r0_ohm"), rot=90),
            _part("x0", "inductor", 5.5, 2, "X0", ohm("x0_ohm"), rot=90),
            _part("t", "transformer", 9.5, 2, "Ideal", side="above"),
            _part("req", "resistor", 13, 1, "Req", ohm("req_ohm")),
            _part("xeq", "inductor", 16.5, 1, "Xeq", ohm("xeq_ohm")),
            _part("c", "terminal", 19, 1, "HV", _given(p, "V", "v_hv"), side="above"),
            _part("d", "terminal", 19, 3),
        ],
        _nets("a.a r0.a x0.a t.p1", "b.a r0.b x0.b t.p2", "t.s1 req.a", "req.b xeq.a", "xeq.b c.a", "t.s2 d.a"),
    )


def bjt_bias(p: Problem) -> Panel:
    beta = number(p, "beta")
    return _panel(
        [
            _part("vcc", "vsource", 0, 4, "VCC", _given(p, "V", "vcc"), side="left"),
            _part("r1", "resistor", 2, 2, "R1", _given(p, "Ω", "r1"), rot=90),
            _part("r2", "resistor", 2, 6, "R2", _given(p, "Ω", "r2"), rot=90),
            _part("q", "bjt", 6, 4, "Q" if beta is None else f"β = {beta:g}", side="right"),
            _part("rc", "resistor", 6, 2, "RC", _given(p, "Ω", "rc"), rot=90),
            _part("re", "resistor", 6, 6, "RE", _given(p, "Ω", "re"), rot=90),
            _part("g", "ground", 4, 7),
        ],
        _nets("vcc.p r1.a rc.a", "r1.b r2.a q.b", "rc.b q.c", "q.e re.a", "vcc.n r2.b g.a re.b"),
    )


def opamp(p: Problem) -> Panel:
    config = str(p.get("config") or "inverting")
    raw = p.get("vin")
    volts = [float(v) for v in (raw if isinstance(raw, list) else [raw]) if isinstance(v, (int, float))]

    def vin(n: int, x: float, y: float) -> Part:
        name = "Vin" if config in {"inverting", "noninverting", "follower"} else f"V{n + 1}"
        return _part(f"v{n + 1}", "terminal", x, y, name, as_given(volts[n], "V") if n < len(volts) else None, side="left")

    def res(name: str, x: float, y: float, **more: Any) -> Part:
        return _part(name, "resistor", x, y, name.capitalize(), _given(p, "Ω", name), **more)

    amp = _part("oa", "opamp", 7, 3)
    out = _part("out", "terminal", 10, 3, "Vout", unknown=True)
    rf = res("rf", 7, 0.5)
    if config == "noninverting":
        parts = [vin(0, 4, 3.5), res("r1", 3, 2.5), rf, _part("g", "ground", 1, 3)]
        nets = ["g.a r1.a", "r1.b oa.inn rf.a", "v1.a oa.inp"]
    elif config == "follower":
        parts, nets = [vin(0, 4, 3.5)], ["v1.a oa.inp", "oa.out oa.inn"]
    elif config == "summing":
        count = max(2, min(3, len(volts) or 2))
        rows = [2.5, 4.5, 6.5][:count]
        parts = [x for n, y in enumerate(rows) for x in (vin(n, 0, y), res(f"r{n + 1}", 2, y))]
        parts += [rf, _part("g", "ground", 5.5, 4)]
        nets = [f"v{n + 1}.a r{n + 1}.a" for n in range(count)]
        nets += ["r1.b oa.inn rf.a", "oa.inp g.a", *[f"r{n}.b r{n + 1}.b" for n in range(1, count)]]
    elif config == "difference":
        parts = [vin(0, 0, 2.5), res("r1", 2, 2.5), vin(1, 0, 4.5), res("r2", 2, 4.5), res("r3", 4.5, 6, rot=90), rf]
        parts.append(_part("g", "ground", 4.5, 7))
        nets = ["v1.a r1.a", "v2.a r2.a", "r1.b oa.inn rf.a", "r2.b r3.a oa.inp", "r3.b g.a"]
    else:
        parts = [vin(0, 0, 2.5), res("r1", 2, 2.5), rf, _part("g", "ground", 5.5, 4)]
        nets = ["v1.a r1.a", "r1.b oa.inn rf.a", "oa.inp g.a"]
    if config != "follower":
        nets.append("rf.b oa.out")
    return _panel([*parts, amp, out], _nets(*nets, "oa.out out.a"))


# --- power electronics ------------------------------------------------------------------------


def _output(p: Problem, x: float, value: str | None = None) -> tuple[list[Part], list[str]]:
    """Output capacitor and load, from the rail at y = 1 to the rail at y = 3."""
    out = _part("o", "terminal", x + 5, 1, "Vo", value) if value else _part("o", "terminal", x + 5, 1, "Vo", unknown=True)
    parts = [
        _part("c", "capacitor", x, 2, "C", _given(p, "F", "c"), rot=90),
        _part("r", "resistor", x + 3, 2, "R", _given(p, "Ω", "r"), rot=90),
        out,
        _part("z", "terminal", x + 5, 3, "−"),
    ]
    return parts, ["c.a r.a o.a", "c.b r.b z.a"]


def buck(p: Problem) -> Panel:
    parts, nets = _output(p, 8.5, _given(p, "V", "vout"))
    parts += [
        _part("v", "vsource", 0, 2, "Vin", _given(p, "V", "vin"), side="left"),
        _part("s", "switch", 2, 1, "S"),
        _part("d", "diode", 4, 2, "D", rot=270),
        _part("l", "inductor", 6, 1, "L", _given(p, "H", "l")),
        _part("g", "ground", 2, 3),
    ]
    return _panel(parts, _nets("v.p s.a", "s.b d.k l.a", "l.b c.a", "v.n g.a d.a c.b", *nets))


def boost(p: Problem) -> Panel:
    parts, nets = _output(p, 8.5)
    parts += [
        _part("v", "vsource", 0, 2, "Vin", _given(p, "V", "vin"), side="left"),
        _part("l", "inductor", 2, 1, "L", _given(p, "H", "l")),
        _part("s", "switch", 4, 2, "S", rot=90),
        _part("d", "diode", 6, 1, "D"),
        _part("g", "ground", 2, 3),
    ]
    return _panel(parts, _nets("v.p l.a", "l.b s.a d.a", "d.k c.a", "v.n g.a s.b c.b", *nets))


def buck_boost(p: Problem) -> Panel:
    parts, nets = _output(p, 8.5)
    parts += [
        _part("v", "vsource", 0, 2, "Vin", _given(p, "V", "vin"), side="left"),
        _part("s", "switch", 2, 1, "S"),
        _part("l", "inductor", 4, 2, "L", _given(p, "H", "l"), rot=90),
        _part("d", "diode", 6.5, 1, "D", rot=180, side="above"),
        _part("g", "ground", 2, 3),
    ]
    return _panel(parts, _nets("v.p s.a", "s.b l.a d.k", "d.a c.a", "v.n g.a l.b c.b", *nets))


_VALVES = {"T": ("scr", 270), "D": ("diode", 270), "S": ("switch", 90)}


def _legs(top: str, bottom: str, xs: list[float], y_top: float, y_bottom: float) -> tuple[list[Part], list[str]]:
    """Bridge legs. Upper valves share the + rail, lower ones the − rail; numbered in firing order."""
    n = len(xs)
    parts, nets, rails = [], [], (["", ""])
    for k, x in enumerate(xs):
        up, low = (2 * k + 1, (2 * k + 3) % (2 * n) + 1) if n == 3 else (2 * k + 1, 4 - 2 * k)
        for side, letter, num, y in (("u", top, up, y_top), ("l", bottom, low, y_bottom)):
            kind, rot = _VALVES[letter]
            parts.append(_part(f"{side}{k}", kind, x, y, f"{letter}{num}", rot=rot))
        hot, cold = ("a", "b") if top == "S" else ("k", "a")
        mid_up, mid_low = ("b", "a") if top == "S" else ("a", "k")
        nets.append(f"u{k}.{mid_up} l{k}.{mid_low}")
        rails[0] += f" u{k}.{hot}"
        rails[1] += f" l{k}.{cold}"
    return parts, [*nets, *rails]


def _dc_load(p: Problem, x: float, top: float, bottom: float) -> tuple[list[Part], list[str]]:
    """A resistor, or a resistor with a large inductor when the current is taken as smooth."""
    middle = (top + bottom) / 2
    if str(p.get("load") or "R") == "R":
        return [_part("r", "resistor", x, middle, "Load R", rot=90)], ["r.a", "r.b"]
    current = _given(p, "A", "io_a") if number(p, "io_a") else None
    parts = [
        _part("r", "resistor", x, middle - 1, "Load" + (f"\nIo = {current}" if current else ""), rot=90),
        _part("lo", "inductor", x, middle + 1, "Large L", rot=90),
    ]
    return parts, ["r.a", "lo.b", "r.b lo.a"]


def _firing(p: Problem) -> str:
    alpha = number(p, "alpha_deg")
    return "" if alpha is None else f"Fired at α = {alpha:g}°"


def rectifier_1ph(p: Problem) -> Panel:
    topology = str(p.get("topology") or "full")
    volts = _given(p, "V", "v_rms")
    ac = _part("ac", "acsource", 0, 3, "AC", volts and f"{volts} rms", side="left")
    if topology == "half":
        smooth = len(_dc_load(p, 0, 1, 5)[1]) > 2  # the current then needs a way round while T1 is off
        load, ends = _dc_load(p, 7 if smooth else 5, 1, 5)
        parts = [ac, _part("t", "scr", 2, 0, "T1"), *load]
        nets = ["ac.p t.a", *ends[2:]]
        if smooth:
            parts.append(_part("d", "diode", 4.5, 3, "D", rot=270))
            nets += [f"t.k d.k {ends[0]}", f"ac.n d.a {ends[1]}"]
        else:
            nets += [f"t.k {ends[0]}", f"ac.n {ends[1]}"]
        return _panel(parts, _nets(*nets), title=_firing(p))
    legs, nets = _legs("T", "D" if topology == "semi" else "T", [0, 6], 1.5, 6.5)
    load, ends = _dc_load(p, 9, 2, 6)
    across = ac | {"at": [3, 4], "rot": 90, "side": "below"}
    wires = [*nets[:2], "u0.a ac.n", "ac.p u1.a", f"{nets[2]} {ends[0]}", f"{nets[3]} {ends[1]}", *ends[2:]]
    return _panel([*legs, across, *load], _nets(*wires), title=_firing(p))


def rectifier_3ph(p: Problem) -> Panel:
    topology = str(p.get("topology") or "full")
    volts = _given(p, "V", "v_ll_rms")
    names = [f"a, {volts} line to line" if volts else "a", "b", "c"]
    if topology == "half":
        load, ends = _dc_load(p, 7, 1, 5)
        parts = [_part(f"p{k}", "acsource", 1, 2 * k, names[k], rot=90, side="above") for k in range(3)]
        parts += [*[_part(f"t{k}", "scr", 4, 2 * k, f"T{k + 1}") for k in range(3)], *load]
        wires = [*[f"p{k}.p t{k}.a" for k in range(3)], f"{ends[0]} t0.k t1.k t2.k", f"p0.n p1.n p2.n {ends[1]}", *ends[2:]]
        return _panel(parts, _nets(*wires), title=_firing(p))
    legs, nets = _legs("T", "D" if topology == "semi" else "T", [5, 7.5, 10], 1, 9)
    load, ends = _dc_load(p, 13, 3, 7)
    phases = [_part(f"p{k}", "acsource", 1.5, 3 + 2 * k, names[k], rot=90, side="above") for k in range(3)]
    wires = [*nets[:3], *[f"p{k}.p u{k}.a" for k in range(3)], "p0.n p1.n p2.n"]
    return _panel([*phases, *legs, *load], _nets(*wires, f"{nets[3]} {ends[0]}", f"{nets[4]} {ends[1]}", *ends[2:]), title=_firing(p))


def inverter(p: Problem, legs_count: int = 3) -> Panel:
    source = _part("v", "vsource", 0, 5, "Vdc", _given(p, "V", "vdc"), side="left")
    xs = [3.0, 5.5, 8.0][:legs_count] if legs_count == 3 else [3.0, 8.0]
    legs, nets = _legs("S", "S", xs, 1, 9)
    rails = [f"v.p {nets[-2]}", f"v.n {nets[-1]}"]
    if legs_count == 2:
        load = _part("z", "impedance", 5.5, 5, "Load, vo")
        return _panel([source, *legs, load], _nets(*nets[:2], *rails, "u0.b z.a", "z.b u1.b"))
    outs = [_part(f"o{k}", "terminal", 11, 3 + 2 * k, f"Phase {'abc'[k]}") for k in range(3)]
    return _panel([source, *legs, *outs], _nets(*nets[:3], *rails, *[f"u{k}.b o{k}.a" for k in range(3)]))


# --- control ----------------------------------------------------------------------------------

_SUPERSCRIPT = str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")


def _poly(coeffs: list[Any], var: str) -> str:
    text = ""
    for n, c in enumerate(coeffs):
        power, c = len(coeffs) - 1 - n, float(c)
        if not c:
            continue
        size = "" if abs(c) == 1 and power else f"{abs(c):.4g}"
        name = "" if not power else var if power == 1 else var + str(power).translate(_SUPERSCRIPT)
        sign = (" − " if c < 0 else " + ") if text else ("−" if c < 0 else "")
        text += sign + size + name
    return text or "0"


def _ratio(num: list[Any], den: list[Any], var: str = "s") -> str:
    top, bottom = _poly(num, var), _poly(den, var)
    if bottom == "1":
        return top
    wrap = [f"({t})" if " " in t else t for t in (top, bottom)]
    return " / ".join(wrap)


def transfer_function(p: Problem, var: str = "s", gain: float = 1.0) -> str | None:
    num, den = p.get("num"), p.get("den")
    if isinstance(num, list) and isinstance(den, list) and num and den:
        return _ratio([gain * float(c) for c in num], den, var)
    return str(p["tf"]) if p.get("tf") else None


def _box(pid: str, x: float, y: float, label: str, value: str | None = None, **more: Any) -> tuple[Part, float]:
    """A block starting at x, and where it ends. It is as wide as its longest line."""
    width = max(2, math.ceil(max(len(label), len(value or "")) * 0.19 + 0.4))
    return _part(pid, "block", x + width / 2, y, label, value, w=width, **more), x + width


def _chain(blocks: list[tuple[str, str | None]], ref: str, out: str, back: tuple[str, str | None] | None = None, *, closed: bool = True) -> Panel:
    """Blocks in a row. When closed, the output is taken back to a summing point, through ``back`` if given."""
    parts = [_part("ref", "signal", 0, 0, ref, side="left")]
    wires, last, x = [], "ref.a", 1.0
    if closed:
        parts.append(_part("sum", "sum", 2, 0, signs={"w": "+", "s": "−"}))
        wires += _arrows("ref.a sum.w")
        last, x = "sum.e", 3.5
    for n, (label, value) in enumerate(blocks):
        part, end = _box(f"g{n}", x, 0, label, value)
        parts.append(part)
        wires += _arrows(f"{last} g{n}.in")
        last, x = f"g{n}.out", end + 1
    if not closed:
        return _panel([*parts, _part("out", "signal", x + 0.5, 0, out, side="right")], [*wires, *_arrows(f"{last} out.a")], "block")
    parts += [_part("tap", "junction", x, 0), _part("out", "signal", x + 1.5, 0, out, side="right")]
    wires += [*_nets(f"{last} tap.a"), *_arrows("tap.a out.a")]
    if back is None:
        return _panel(parts, [*wires, *_arrows("tap.a sum.s")], "block")
    width = _box("h", 0, 0, *back)[1]
    parts.append(_box("h", math.floor(2 + (x - 2 - width) / 2), 2.5, *back, flip=True)[0])
    return _panel(parts, [*wires, *_arrows("tap.a h.in", "h.out sum.s")], "block")


def unity_loop(p: Problem) -> Panel:
    return _chain([("G(s)", transfer_function(p))], "R(s)", "Y(s)")


def discrete_system(p: Problem) -> Panel:
    ts = _given(p, "s", "ts", "sample_time")
    note = f", every {ts}" if ts else ""
    if p.get("continuous_num") and p.get("continuous_den"):
        plant = _ratio(p["continuous_num"], p["continuous_den"])
        return _chain([("Hold" + note, None), ("G(s)", plant)], "u[k]", "y(t)", closed=False)
    return _chain([("H(z)" + note, transfer_function(p, "z"))], "u[k]", "y[k]", closed=False)


def pid_loop(p: Problem) -> Panel:
    k, lag, tau = (number(p, key) for key in ("k_plant", "l_s", "t_s"))
    plant = None
    if k is not None and lag is not None and tau is not None:
        plant = f"{k:g} e^(−{lag:g}s) / ({tau:g}s + 1)"
    return _chain([(f"{p.get('mode') or 'PID'} controller", None), ("Plant", plant)], "r", "y")


def compensated_loop(p: Problem, name: str, form: str) -> Panel:
    gain = number(p, "kv_target") or number(p, "k") or 1.0
    return _chain([(name, form), ("Plant with gain", transfer_function(p, gain=gain))], "R(s)", "Y(s)")


def frequency_control(p: Problem) -> Panel:
    """Droop feeds the frequency change back to the governor; the load change enters after the turbine."""
    droop, damping, load = number(p, "r_pu"), number(p, "d_pu"), number(p, "delta_pd_pu")
    gov, end = _box("gov", 3.5, 0, "Governor, turbine")
    area, far = _box("area", end + 3, 0, "Inertia and load", f"D = {damping:g}" if damping else None)
    back, _ = _box("droop", math.floor((end + 3) / 2), 2.5, "Droop", f"1/R = {1 / droop:g}" if droop else "1/R", flip=True)
    parts = [
        _part("ref", "signal", 0, 0, "Set point", side="left"),
        _part("sum", "sum", 2, 0, signs={"w": "+", "s": "−"}),
        gov,
        _part("mix", "sum", end + 1.5, 0, signs={"w": "+", "n": "−"}),
        _part("pd", "signal", end + 1.5, -2, "Load change ΔPD", f"{load:g} pu" if load is not None else None, side="above"),
        area,
        back,
        _part("tap", "junction", far + 1, 0),
        _part("out", "signal", far + 2.5, 0, "Δf", unknown=True, side="right"),
    ]
    wires = _arrows("ref.a sum.w", "sum.e gov.in", "gov.out mix.w", "pd.a mix.n", "mix.e area.in", "tap.a out.a", "tap.a droop.in", "droop.out sum.s")
    return _panel(parts, [*wires, *_nets("area.out tap.a")], "block")


# --- power systems, one line for three phases ---------------------------------------------------

_FAULTS = {"LG": "line to ground", "SLG": "line to ground", "LL": "line to line", "LLG": "double line to ground", "3PH": "three phase", "LLL": "three phase"}


def _sensing(*pairs: str) -> list[dict[str, Any]]:
    return [w | {"dashed": True} for w in _arrows(*pairs)]


def network_fault(p: Problem) -> Panel:
    rows = [f"Z{'₁₂₀'[n]} = {z:g} pu" for n, key in enumerate(("z1_pu", "z2_pu", "z0_pu")) if (z := number(p, key)) is not None]
    fault = str(p.get("fault_type") or "").upper()
    return _panel(
        [
            _part("g", "gen", 0, 0, "Source", side="above"),
            _part("b1", "bus", 2, 0),
            _part("z", "impedance", 4.5, 0, "\n".join(rows) or "Network", side="above"),
            _part("b2", "bus", 7, 0, "Faulted bus", side="above"),
            _part("f", "fault", 8.5, 0, f"Fault, {_FAULTS.get(fault, fault)}" if fault else "Fault", side="right"),
        ],
        _nets("g.a b1.w", "b1.e z.a", "z.b b2.w", "b2.e f.a"),
        "oneline",
    )


def _feeder(p: Problem, ct: str | None, relay: str, relay_label: str, fault: str | None) -> Panel:
    return _panel(
        [
            _part("g", "gen", 0, 0, "Source", side="above"),
            _part("b", "bus", 2, 0),
            _part("cb", "breaker", 4, 0, "Breaker", side="above"),
            _part("ct", "ct", 7, 0, "CT", ct, side="above"),
            _part("r", "relay", 7, 2.5, relay_label, mark=relay, side="right"),
            _part("f", "fault", 10, 0, "Fault", fault, side="right"),
        ],
        [*_nets("g.a b.w", "b.e cb.a", "cb.b ct.a", "ct.b f.a"), *_sensing("ct.s r.n", "r.w cb.t")],
        "oneline",
    )


def _ct_ratio(p: Problem, primary: str, secondary: str | None = None) -> str | None:
    first = number(p, primary)
    second = number(p, secondary) if secondary else 1.0
    return None if first is None else f"{first:g}/{1.0 if second is None else second:g} A"


def overcurrent(p: Problem) -> Panel:
    ct = _ct_ratio(p, "ct_primary_a", "ct_secondary_a") or _ct_ratio(p, "ct_primary", "ct_secondary")
    pickup = _given(p, "A", "relay_pickup_a", "pickup_secondary_a")
    return _feeder(p, ct, "50/51", f"Picks up at {pickup}" if pickup else "Relay", _given(p, "A", "fault_current_a", "i_fault_a"))


def idmt(p: Problem) -> Panel:
    plug, tms = number(p, "plug_setting"), number(p, "tms")
    rows = [f"Plug setting {plug:g}" if plug is not None else "", f"TMS = {tms:g}" if tms is not None else ""]
    label = "\n".join(r for r in rows if r) or "Relay"
    return _feeder(p, _ct_ratio(p, "ct_primary_a", "ct_secondary_a"), "51", label, _given(p, "A", "i_fault_a"))


def coordination(p: Problem) -> Panel:
    tms = number(p, "r1_tms")
    return _panel(
        [
            _part("g", "gen", 0, 0, "Source", side="above"),
            _part("b1", "bus", 2, 0),
            _part("cb2", "breaker", 3.5, 0),
            _part("ct2", "ct", 6, 0, "CT", _ct_ratio(p, "r2_ct_primary_a"), side="above"),
            _part("r2", "relay", 6, 2.5, "Upstream relay\nTMS", unknown=True, mark="R2", side="right"),
            _part("b2", "bus", 9, 0),
            _part("cb1", "breaker", 10.5, 0),
            _part("ct1", "ct", 13, 0, "CT", _ct_ratio(p, "r1_ct_primary_a"), side="above"),
            _part("r1", "relay", 13, 2.5, "Nearer relay" + (f"\nTMS = {tms:g}" if tms is not None else ""), mark="R1", side="right"),
            _part("f", "fault", 15.5, 0, "Fault", _given(p, "A", "i_fault_a"), side="right"),
        ],
        [
            *_nets("g.a b1.w", "b1.e cb2.a", "cb2.b ct2.a", "ct2.b b2.w", "b2.e cb1.a", "cb1.b ct1.a", "ct1.b f.a"),
            *_sensing("ct2.s r2.n", "r2.w cb2.t", "ct1.s r1.n", "r1.w cb1.t"),
        ],
        "oneline",
    )


def differential(p: Problem) -> Panel:
    return _panel(
        [
            _part("b1", "bus", 0, 0),
            _part("c1", "ct", 2.5, 0, "I1", _given(p, "A", "i1_a"), side="above"),
            _part("z", "impedance", 5.5, 0, "Protected part", side="above"),
            _part("c2", "ct", 8.5, 0, "I2", _given(p, "A", "i2_a"), side="above"),
            _part("b2", "bus", 11, 0),
            _part("r", "relay", 5.5, 2.5, "Trips on the difference", mark="87", side="below"),
        ],
        [*_nets("b1.e c1.a", "c1.b z.a", "z.b c2.a", "c2.b b2.w"), *_sensing("c1.s r.w", "c2.s r.e")],
        "oneline",
    )


def distance(p: Problem) -> Panel:
    ct, vt, z, angle = (number(p, k) for k in ("ct_ratio", "vt_ratio", "z_line_ohm", "line_angle_deg"))
    line = None if z is None else f"{z:g} Ω" + ("" if angle is None else f" at {angle:g}°")
    return _panel(
        [
            _part("g", "gen", 0, 0, "Source", side="above"),
            _part("b", "bus", 2, 0),
            _part("vt", "vt", 3, 2.5, "VT", f"{vt:g} to 1" if vt is not None else None, side="left"),
            _part("ct", "ct", 6, 0, "CT", f"{ct:g} to 1" if ct is not None else None, side="above"),
            _part("r", "relay", 6, 3.5, "Distance relay", mark="21", side="right"),
            _part("z", "impedance", 9, 0, "Line", line, side="above"),
            _part("b2", "bus", 11.5, 0),
        ],
        [*_nets("g.a b.w", "b.e ct.a", "ct.b z.a", "z.b b2.w", "b.s vt.a"), *_sensing("vt.s r.w", "ct.s r.n")],
        "oneline",
    )


def machine_to_grid(p: Problem) -> Panel:
    """One generator, two lines, an infinite bus. The fault takes out the lower line."""
    pm = _given(p, "pu", "pm_pu")
    return _panel(
        [
            _part("g", "gen", 0, 0, "Generator" + (f"\nPm = {pm}" if pm else ""), side="above"),
            _part("b1", "bus", 2.5, 0),
            _part("l1", "impedance", 5.5, -0.5, "Line 1", side="above"),
            _part("l2", "impedance", 5.5, 0.5, "Line 2", side="below"),
            _part("b2", "bus", 9, 0, "Infinite bus", side="right"),
            _part("f", "fault", 7.5, 0.5, "Fault", side="below"),
        ],
        _nets("g.a b1.w", "b1.n l1.a", "l1.b b2.n", "b1.s l2.a", "l2.b f.a", "f.a b2.s"),
        "oneline",
    )
