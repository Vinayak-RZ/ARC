"""N-unit economic dispatch by λ-iteration with limits (EEC-301 Exp 8)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal

import numpy as np

UnitStatus = Literal["free", "at_min", "at_max"]


@dataclass(frozen=True)
class EdUnit:
    a: float
    b: float
    c: float
    pmin: float
    pmax: float


@dataclass(frozen=True)
class EdCase:
    units: tuple[EdUnit, ...]

    @classmethod
    def from_coeff_lists(
        self,
        a: list[float],
        b: list[float],
        c: list[float],
        pmin: list[float],
        pmax: list[float],
    ) -> EdCase:
        return EdCase(
            units=tuple(EdUnit(a[i], b[i], c[i], pmin[i], pmax[i]) for i in range(len(a)))
        )

    @classmethod
    def eec301_default(cls) -> EdCase:
        return cls.from_coeff_lists(
            a=[500.0, 400.0, 200.0],
            b=[5.3, 5.5, 5.8],
            c=[0.004, 0.006, 0.009],
            pmin=[50.0, 30.0, 20.0],
            pmax=[300.0, 150.0, 120.0],
        )


def incremental_cost(p: float, unit: EdUnit) -> float:
    return unit.b + 2.0 * unit.c * p


def fuel_cost(p: float, unit: EdUnit) -> float:
    return unit.a + unit.b * p + unit.c * p * p


def dispatch_lambda(
    units: tuple[EdUnit, ...] | list[EdUnit], pd_mw: float, penalty: list[float] | None = None
) -> tuple[list[float], float]:
    """Exact limited dispatch: every unit runs at L_i IC_i = λ or sits on a limit, and ΣP = PD.

    ΣP(λ) is non-decreasing and piecewise linear with a knot where a unit meets a limit,
    so λ is found by interpolating between knots. Fixing violated units one pass at a time
    is not enough: a unit put at Pmin early may have to come off it later.
    """
    pen = penalty or [1.0] * len(units)
    if not units:
        raise ValueError("at least one unit required")
    if any(u.c <= 0 for u in units):
        raise ValueError("positive quadratic c required for λ dispatch")
    if any(u.pmin > u.pmax for u in units):
        raise ValueError("pmin exceeds pmax")
    if any(x <= 0 for x in pen):
        raise ValueError("penalty factors must be positive")
    lo, hi = sum(u.pmin for u in units), sum(u.pmax for u in units)
    if not lo <= pd_mw <= hi:
        raise ValueError(f"demand {pd_mw:g} MW is outside the units' {lo:g} to {hi:g} MW range")

    def outputs(lam: float) -> list[float]:
        return [min(max((lam / k - u.b) / (2.0 * u.c), u.pmin), u.pmax) for u, k in zip(units, pen)]

    knots = sorted(k * incremental_cost(p, u) for u, k in zip(units, pen) for p in (u.pmin, u.pmax))
    lam = float(np.interp(pd_mw, [sum(outputs(x)) for x in knots], knots))
    return outputs(lam), lam


def solve_lambda_ed(case: EdCase, pd_mw: float) -> dict[str, Any]:
    """Equal-incremental-cost dispatch with unit limits (Kuhn–Tucker)."""
    n = len(case.units)
    p, lam = dispatch_lambda(case.units, pd_mw)
    status: list[UnitStatus] = [
        "at_min" if p[i] <= u.pmin else "at_max" if p[i] >= u.pmax else "free"
        for i, u in enumerate(case.units)
    ]

    ic = [incremental_cost(p[i], case.units[i]) for i in range(n)]
    costs = [fuel_cost(p[i], case.units[i]) for i in range(n)]
    return {
        "PD": pd_mw,
        "lam": lam,
        "P": p,
        "IC": ic,
        "C": costs,
        "total_cost": sum(costs),
        "status": status,
        "sum_P": sum(p),
    }
