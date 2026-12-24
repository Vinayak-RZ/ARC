"""Transmission line R, L, C from conductor catalog id and geometry."""

from __future__ import annotations

import math

from electrical_engineer.reference.catalog import get_record

MU0 = 4e-7 * math.pi
EPS0 = 8.8541878128e-12


def _bundled_radius_m(radius_m: float, n_bundled: int, bundle_spacing_m: float | None) -> float:
    """Equivalent radius of 1 to 4 conductors on a regular polygon of side `bundle_spacing_m`.

    Geometric mean of `radius_m` and the distances to the other subconductors; the square's
    diagonal gives sqrt(2). Pass the GMR for inductance, the outside radius for capacitance.
    """
    if n_bundled == 1:
        return radius_m
    if n_bundled not in (2, 3, 4):
        raise ValueError("n_bundled must be 1 to 4")
    if not bundle_spacing_m or bundle_spacing_m <= 2 * radius_m:
        raise ValueError("a bundle needs bundle_spacing_m, larger than the conductor diameter")
    diagonal = math.sqrt(2.0) if n_bundled == 4 else 1.0
    return (radius_m * diagonal * bundle_spacing_m ** (n_bundled - 1)) ** (1.0 / n_bundled)


def line_sequence_per_km(
    conductor_id: str,
    *,
    length_km: float,
    spacing_m: float | None = None,
    n_bundled: int = 1,
    freq_hz: float = 50.0,
    temp_c: float | None = None,
    bundle_spacing_m: float | None = None,
) -> dict:
    """Per-km R, X, C for phase spacing `spacing_m` (GMD) and subconductor spacing `bundle_spacing_m`."""
    rec = get_record(conductor_id)
    if rec is None:
        raise ValueError(f"unknown conductor {conductor_id}")
    vals = rec["values"]
    gmr_m = float(vals["gmr_m"])
    spacing = spacing_m if spacing_m is not None else float(vals.get("default_spacing_m", 0.5))
    r_key = None
    if temp_c is not None and abs(temp_c - 75.0) < 0.5 and "r_ac_ohm_per_km_75c" in vals:
        r_key = "r_ac_ohm_per_km_75c"
    elif temp_c is not None and abs(temp_c - 20.0) < 0.5 and "r_dc_ohm_per_km_20c" in vals:
        r_key = "r_dc_ohm_per_km_20c"
    elif "r_ac_ohm_per_km_75c" in vals:
        r_key = "r_ac_ohm_per_km_75c"
    elif "r_dc_ohm_per_km_20c" in vals:
        r_key = "r_dc_ohm_per_km_20c"
    else:
        raise ValueError(f"no resistance key for {conductor_id}")
    r_per_km = float(vals[r_key]) / n_bundled
    gmr_b = _bundled_radius_m(gmr_m, n_bundled, bundle_spacing_m)
    r_eq = _bundled_radius_m(float(vals["diameter_m"]) / 2.0, n_bundled, bundle_spacing_m)
    if spacing <= max(r_eq, gmr_b):
        raise ValueError("phase spacing must exceed the conductor or bundle radius")
    x_per_km = freq_hz * MU0 * math.log(spacing / gmr_b) * 1000.0
    l_h_per_km = x_per_km / (2.0 * math.pi * freq_hz)
    l_mh_per_km = l_h_per_km * 1000.0
    if "c_nf_per_km_nominal" in vals:
        c_nf_per_km = float(vals["c_nf_per_km_nominal"])
    else:
        c_nf_per_km = 2.0 * math.pi * EPS0 / math.log(spacing / r_eq) * 1e12
    return {
        "conductor_id": conductor_id,
        "length_km": length_km,
        "r_ohm": r_per_km * length_km,
        "x_ohm": x_per_km * length_km,
        "c_nF": c_nf_per_km * length_km,
        "r_ohm_per_km": r_per_km,
        "x_ohm_per_km": x_per_km,
        "l_mh_per_km": l_mh_per_km,
        "c_nf_per_km": c_nf_per_km,
        "gmr_bundled_m": gmr_b,
        "temp_c_used": temp_c,
        "r_lookup_key": r_key,
        "source_id": conductor_id,
    }
