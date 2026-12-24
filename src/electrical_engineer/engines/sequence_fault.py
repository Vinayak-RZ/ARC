"""Sequence-network fault analysis with phase-domain verification."""

from __future__ import annotations

import cmath
import math
from typing import Any, Literal

PhaseName = Literal["a", "b", "c"]

_A = cmath.exp(1j * 2.0 * math.pi / 3.0)
_A2 = _A * _A

# Canonical faults referenced to phase-a prefault Va; permute for other faulted labels.
_CANON_KIND = {
    "SLG": "slg",
    "LL": "ll",
    "LLG": "llg",
    "3PH": "3ph",
}

_PHASE_IDX = {"a": 0, "b": 1, "c": 2}


def _norm_phases(phases: tuple[str, ...] | list[str] | None) -> tuple[str, ...]:
    if not phases:
        return ()
    xs = tuple(sorted({str(p).lower()[0] for p in phases}))
    if any(p not in ("a", "b", "c") for p in xs):
        raise ValueError(f"invalid phase names {phases}")
    return xs


def _norm_fault(ft: str) -> str:
    u = ft.upper().replace(" ", "").replace("-", "")
    aliases = {
        "LG": "SLG",
        "1LG": "SLG",
        "SLG": "SLG",
        "2LL": "LL",
        "LL": "LL",
        "2LLG": "LLG",
        "DLG": "LLG",
        "LLG": "LLG",
        "3PH": "3PH",
        "LLL": "3PH",
        "THREE_PHASE": "3PH",
        "3PHASE": "3PH",
    }
    if u not in aliases:
        raise ValueError(f"unsupported fault type {ft}")
    return aliases[u]


def _seq_to_phase(i0: complex, i1: complex, i2: complex) -> dict[str, complex]:
    ia = i0 + i1 + i2
    ib = i0 + _A2 * i1 + _A * i2
    ic = i0 + _A * i1 + _A2 * i2
    return {"a": ia, "b": ib, "c": ic}


def _phase_to_seq(x: dict[str, complex]) -> tuple[complex, complex, complex]:
    a, b, c = x["a"], x["b"], x["c"]
    return (a + b + c) / 3.0, (a + _A * b + _A2 * c) / 3.0, (a + _A2 * b + _A * c) / 3.0


def _canonical_sequence_currents(
    kind: str,
    v_pre: complex,
    z1: complex,
    z2: complex,
    z0: complex,
    zf: complex,
) -> tuple[complex, complex, complex]:
    """zf: per phase (3ph), line to ground (slg), line to line (ll), common ground path (llg)."""
    if kind == "3ph":
        i1 = v_pre / (z1 + zf)
        return 0j, i1, 0j
    if kind == "slg":
        i1 = v_pre / (z1 + z2 + z0 + 3.0 * zf)
        return i1, i1, i1
    if kind == "ll":
        i1 = v_pre / (z1 + z2 + zf)
        return 0j, i1, -i1
    if kind == "llg":
        zg = z0 + 3.0 * zf
        i1 = v_pre / (z1 + z2 * zg / (z2 + zg))
        return -i1 * z2 / (z2 + zg), i1, -i1 * zg / (z2 + zg)
    raise ValueError(kind)


def _unmap_rotated_phases(phase_i: dict[str, complex], steps: int) -> dict[str, complex]:
    """Map phase currents from rotated-a-fault frame back to actual a,b,c."""
    order = ("a", "b", "c")
    return {order[i]: phase_i[order[(i - steps) % 3]] for i in range(3)}


def analyze_sequence_fault(
    *,
    fault_type: str,
    faulted_phases: tuple[str, ...] | list[str] | None = None,
    v_prefault_pu: complex = 1 + 0j,
    v_angle_deg: float = 0.0,
    z1_pu: complex,
    z2_pu: complex,
    z0_pu: complex,
    zf_pu: complex = 0j,
) -> dict[str, Any]:
    """Return sequence and phase currents (magnitude and angle vs prefault Va)."""
    ft = _norm_fault(fault_type)
    phases = _norm_phases(faulted_phases or ())
    if ft == "SLG" and len(phases) == 3:
        phases = ("a",)
    if ft == "SLG" and len(phases) == 0:
        phases = ("a",)
    if ft == "LL" and len(phases) == 0:
        phases = ("a", "b")
    if ft == "LLG" and len(phases) == 0:
        phases = ("b", "c")
    if ft == "3PH":
        phases = ("a", "b", "c")
    if ft == "SLG" and len(phases) != 1:
        raise ValueError("SLG requires exactly one faulted phase")
    if ft == "LL" and len(phases) != 2:
        raise ValueError("LL requires exactly two faulted phases")
    if ft == "LLG" and len(phases) != 2:
        raise ValueError("LLG requires exactly two faulted phases")

    kind = _CANON_KIND[ft]
    # Canonical LL/LLG networks fault b-c, so their reference phase is the healthy one.
    if ft in ("LL", "LLG"):
        anchor = next(p for p in ("a", "b", "c") if p not in phases)
    else:
        anchor = phases[0]
    rot = _PHASE_IDX[anchor]

    v_pre = v_prefault_pu * cmath.exp(1j * math.radians(v_angle_deg))
    v_rot = v_pre * (_A ** (-rot))
    try:
        i012 = _canonical_sequence_currents(kind, v_rot, z1_pu, z2_pu, z0_pu, zf_pu)
    except ZeroDivisionError as exc:
        raise ValueError("fault loop impedance is zero") from exc
    phase_i = _unmap_rotated_phases(_seq_to_phase(*i012), rot)
    i0, i1, i2 = _phase_to_seq(phase_i)

    ref = cmath.exp(1j * math.radians(v_angle_deg))

    def _pol(z: complex) -> dict[str, float]:
        ang = math.degrees(cmath.phase(z / ref))
        return {"mag_pu": float(abs(z)), "angle_deg": float(ang)}

    v_phase = _seq_to_phase(-z0_pu * i0, v_pre - z1_pu * i1, -z2_pu * i2)
    phase_domain = _phase_domain_verify(ft, phases, phase_i, v_phase, zf_pu)
    seq_phase = phase_i

    out = {
        "fault_type": ft,
        "faulted_phases": list(phases),
        "I0_pu": _pol(i0),
        "I1_pu": _pol(i1),
        "I2_pu": _pol(i2),
        "I_phase_pu": {p: _pol(seq_phase[p]) for p in ("a", "b", "c")},
        "phase_domain_verify": phase_domain,
        "verified": phase_domain["ok"],
    }
    if ft == "SLG":
        out["value"] = out["I_phase_pu"][phases[0]]["mag_pu"]
    elif ft == "LL":
        out["value"] = math.sqrt(3.0) * out["I1_pu"]["mag_pu"]
    elif ft == "3PH":
        out["value"] = out["I1_pu"]["mag_pu"]
    else:
        out["value"] = max(out["I_phase_pu"][p]["mag_pu"] for p in phases)
    return out


def _phase_domain_verify(
    ft: str,
    phases: tuple[str, ...],
    i: dict[str, complex],
    v: dict[str, complex],
    zf: complex,
    *,
    tol: float = 1e-6,
) -> dict[str, Any]:
    """Residuals of the fault boundary conditions on the phase currents and fault-point voltages."""
    residuals = [i[p] for p in ("a", "b", "c") if p not in phases]
    if ft == "SLG":
        residuals.append(v[phases[0]] - zf * i[phases[0]])
    elif ft == "LL":
        p, q = phases
        residuals += [i[p] + i[q], v[p] - v[q] - zf * i[p]]
    elif ft == "LLG":
        residuals += [v[p] - zf * sum(i[q] for q in phases) for p in phases]
    else:
        residuals += [v[p] - zf * i[p] for p in phases]
    scale = max(1.0, *(abs(x) for x in i.values()))
    ok = all(abs(x) <= tol * scale for x in residuals)
    out: dict[str, Any] = {"ok": ok, "I_abc_check_pu": {p: float(abs(i[p])) for p in i}}
    if not ok:
        out["error"] = f"{ft}: fault boundary conditions not met"
    return out


def legacy_scalar_current(
    fault_type: str,
    v_prefault: complex,
    z1: complex,
    z2: complex,
    z0: complex,
    zf: complex = 0j,
    *,
    faulted_phases: tuple[str, ...] | None = None,
) -> complex:
    """Backward-compatible scalar (phase-a magnitude driver for gold lg/ll)."""
    ft = _norm_fault(fault_type)
    phases = faulted_phases
    if phases is None:
        if ft == "SLG":
            phases = ("a",)
        elif ft == "LL":
            phases = ("a", "b")
        elif ft == "LLG":
            phases = ("b", "c")
        elif ft == "3PH":
            phases = ("a", "b", "c")
    r = analyze_sequence_fault(
        fault_type=fault_type,
        faulted_phases=phases,
        v_prefault_pu=v_prefault,
        z1_pu=z1,
        z2_pu=z2,
        z0_pu=z0,
        zf_pu=zf,
    )
    pick = max(r["faulted_phases"], key=lambda p: r["I_phase_pu"][p]["mag_pu"])
    ph = r["I_phase_pu"][pick]
    return ph["mag_pu"] * cmath.exp(1j * math.radians(ph["angle_deg"]))
