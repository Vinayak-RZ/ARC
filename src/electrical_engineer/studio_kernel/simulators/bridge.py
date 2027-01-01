"""Syllabus simulator: bridge.

Arms: Z1 (the unknown) and Z2 leave one end of the supply, Z3 and Z4 reach the other, the detector
joins Z1/Z3 to Z2/Z4, so balance is ``Z1 Z4 = Z2 Z3``. Maxwell has C across R4, Hay has C in series
with R4, and Schering has a standard capacitor as Z3 with C4 across R4.

``bridge_balance`` says which unknown the parts stand for. The circuit solver is then asked, separately,
whether that unknown really leaves nothing across the detector. Give ``r_x`` / ``l_x`` / ``c_x`` and
it also says what the detector reads with that part in the bridge, balanced or not.
"""

from __future__ import annotations

import cmath
import math
from typing import Any

KIND = "bridge"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {
    "kind": {"type": "string", "enum": ["wheatstone", "kelvin", "maxwell", "hay", "schering"]},
    "r1": {"type": "number"},
    "r2": {"type": "number"},
    "r3": {"type": "number"},
    "l3": {"type": "number"},
    "c3": {"type": "number"},
    "r4": {"type": "number"},
    "c4": {"type": "number", "description": "Schering only: the capacitor across R4"},
    "f_hz": {"type": "number", "description": "Hay, and the AC detector of Maxwell and Schering"},
    "r_x": {"type": "number", "description": "A real part in the unknown arm: its resistance"},
    "l_x": {"type": "number", "description": "Maxwell and Hay: its inductance"},
    "c_x": {"type": "number", "description": "Schering: its capacitance"},
    "v_supply": {"type": "number", "description": "Supply, in volts (rms for the AC bridges)"},
}


_DEFAULTS = {
    "wheatstone": {"r2": 100, "r3": 100, "r4": 100, "c3": 0, "f_hz": 1000},
    "kelvin": {"r2": 100, "r3": 1000, "r4": 1000, "c3": 0, "f_hz": 1000},
    "maxwell": {"r2": 100, "r3": 1000, "c3": 1e-6, "r4": 1000, "f_hz": 1000},
    "hay": {"r2": 100, "r3": 1000, "c3": 1e-6, "r4": 100, "f_hz": 1000},
    "schering": {"r2": 1000, "r4": 100, "c3": 1e-7, "r3": 0, "f_hz": 1000},
}
_AC = {"maxwell", "hay", "schering"}
_LINK_OHM = 0.1  # the lead between the unknown and the standard in the Kelvin double bridge


def _detector(kind: str, p: dict[str, float], volts: float, rx: float, x: float) -> complex:
    """Detector voltage from the circuit solver, with ``rx`` (and L or C ``x``) as the unknown arm."""
    from electrical_engineer.engines.circuit_mna import mna_solve

    ac = kind in _AC
    cir = [f"V1 top 0 {'AC ' if ac else ''}{volts!r}", f"R2 top d {p['r2']!r}"]
    if kind == "kelvin":
        # Standard resistor between the link and the far end; a second pair of ratio arms straddles the link.
        cir = [f"V1 top 0 {volts!r}", f"Rx top x {rx!r}", f"Rl x y {_LINK_OHM!r}", f"Rs y 0 {p['r2']!r}",
               f"Rp top d {p['r3']!r}", f"Rq d 0 {p['r4']!r}", f"Rpi x c {p['r3']!r}", f"Rqi c y {p['r4']!r}"]  # fmt: skip
    else:
        if kind == "schering":
            cir += [f"R1 top m {rx!r}", f"C1 m c {x!r}", f"C3 c 0 {p['c3']!r}", f"R4 d 0 {p['r4']!r}"]
            if p["c4"] > 0:
                cir.append(f"C4 d 0 {p['c4']!r}")
        else:
            cir.append(f"R3 c 0 {p['r3']!r}")
            if kind == "wheatstone":
                cir += [f"R1 top c {rx!r}", f"R4 d 0 {p['r4']!r}"]
            else:
                cir += [f"R1 top m {rx!r}", f"L1 m c {x!r}"]
                if kind == "maxwell":
                    cir += [f"R4 d 0 {p['r4']!r}", f"C4 d 0 {p['c3']!r}"]
                else:
                    cir += [f"R4 d e {p['r4']!r}", f"C4 e 0 {p['c3']!r}"]
    text = "\n".join(cir)
    how = {"analysis": "ac", "f_hz": p["f_hz"]} if ac else {"analysis": "dc"}
    if not ac:
        return complex(mna_solve(text, probe="v(c,d)", **how)["value"])
    size = mna_solve(text, probe="mag(v(c,d))", **how)["value"]
    angle = mna_solve(text, probe="ph(v(c,d))", **how)["value"]
    return cmath.rect(size, math.radians(angle))


def bridge(body: dict[str, Any]) -> dict[str, Any]:
    """The unknown arm at balance, and with a real part in that arm what the detector reads."""
    from electrical_engineer.engines.solvers.measurements import bridge_balance

    kind = str(body.get("kind", "wheatstone"))
    if kind not in _DEFAULTS:
        raise ValueError("unknown bridge")
    p = {k: float(body.get(k, default)) for k, default in _DEFAULTS[kind].items()}
    p["c4"] = float(body.get("c4", 0.0))
    if any(not v >= 0 for v in p.values()):
        raise ValueError("a part of the bridge cannot have a value below zero")
    name = {"maxwell": "Lx", "hay": "Lx", "schering": "Cx"}.get(kind, "Rx")
    r4 = p["r4"]
    if kind == "schering":
        if p["r2"] <= 0:
            raise ValueError("R2 must be more than zero")
        row = bridge_balance("schering", 1.0, 1.0, p["r2"], r4, c2=p["c3"], c4=p["c4"], f_hz=p["f_hz"]) if p["c3"] > 0 and r4 > 0 else None
    else:
        if r4 <= 0:
            raise ValueError("R4 must be more than zero")
        c1 = p["c3"]
        row = bridge_balance(kind, r4, p["r2"], p["r3"], c1=c1, f_hz=p["f_hz"]) if p["r2"] > 0 and p["r3"] > 0 and (name == "Rx" or c1 > 0) else None
    unknown = row["unknown"] if row else 0.0
    rx = row.get("rx_ohm") if row else (None if name == "Rx" else 0.0)
    out: dict[str, Any] = {"ok": True, "tool": "measurement-model", "unknown": unknown, "unknown_name": name, **({} if rx is None else {"rx_ohm": rx})}

    volts = float(body.get("v_supply", 10.0))
    if volts <= 0:
        raise ValueError("the supply must be more than zero volts")
    verified = False
    if unknown > 0:
        left = _detector(kind, p, volts, unknown if name == "Rx" else rx, unknown)
        verified = abs(left) < 1e-7 * volts
    out["status"] = "verified" if verified else "unchecked"

    if "r_x" in body or "l_x" in body or "c_x" in body:
        true_r = float(body.get("r_x", 0.0))
        true_x = float(body.get("l_x" if name == "Lx" else "c_x", 0.0))
        if true_r < 0 or true_x < 0 or (name == "Rx" and true_r <= 0) or (name == "Cx" and true_x <= 0):
            raise ValueError("the part being measured needs a value above zero")
        seen = _detector(kind, p, volts, true_r, true_x)
        out["detector"] = {"volts": abs(seen), "re": seen.real, "im": seen.imag, "fraction": abs(seen) / volts}

    out["figures"] = [
        {
            "title": f"{kind} balance",
            "diagram": "bridge",
            "unknown_name": name,
            "unknown": unknown,
            "arms": [["Z1", unknown], ["Z2", p["r2"]], ["Z3", p["c3"] if kind == "schering" else p["r3"]], ["Z4", r4]],
        }
    ]
    return out


run = bridge
