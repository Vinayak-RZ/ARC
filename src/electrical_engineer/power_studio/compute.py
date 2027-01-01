"""The answer the page, the agent tools and the CLI all read.

The numbers come from ``bus_network.newton``; ``bus_network.sweep`` works them out again. A number is
"verified" only when the two agree to ``TOLERANCE`` (per unit), otherwise "unchecked" with a reason.
"""

from __future__ import annotations

import cmath
import math
from typing import Any

from electrical_engineer.engines import bus_network

TOLERANCE = 1e-6  # per unit of the base
LIMIT_MARGIN = 0.005  # the second method must solve this much below the limit and fail this much above
LIMIT_END = 1e6

NO_SECOND = "The second method could not settle on an answer, so this is not checked."
DIFFERENT = "The two methods give different answers. Do not rely on this one."
UNBALANCED = "Supply does not equal load plus losses. Do not rely on this one."
COLLAPSE = "The voltage collapses: the network cannot carry this much power."


def _value(main: float, second: float | None, unit: str, scale: float) -> dict[str, Any]:
    """One result with its status; ``scale`` is what 1 per unit is in ``unit``."""
    out: dict[str, Any] = {"value": main, "unit": unit, "status": "verified"}
    if second is None or not math.isclose(main, second, rel_tol=TOLERANCE, abs_tol=TOLERANCE * scale):
        out.update(status="unchecked", reason=NO_SECOND if second is None else DIFFERENT)
    return out


def _problem(diagram: dict[str, Any]) -> dict[str, Any]:
    """The network in per unit, supply first, closed lines only."""
    mva, kv = diagram["base"]["mva"], diagram["base"]["kv"]
    buses = sorted(diagram["buses"], key=lambda b: b["kind"] != "supply")
    at = {b["id"]: i for i, b in enumerate(buses)}
    closed = [ln for ln in diagram["lines"] if not ln["open"]]
    z_base = kv * kv / mva
    loads = [diagram["loads"].get(b["id"], {"mw": 0.0, "mvar": 0.0}) for b in buses]
    return {
        "mva": mva,
        "kv": kv,
        "amps": mva * 1000 / (math.sqrt(3) * kv),
        "buses": buses,
        "at": at,
        "closed": {ln["id"]: k for k, ln in enumerate(closed)},
        "lines": [(at[ln["from"]], at[ln["to"]], complex(ln["r_ohm"], ln["x_ohm"]) / z_base) for ln in closed],
        "load": [complex(x["mw"], x["mvar"]) / mva for x in loads],
        "cap": [diagram["capacitors"].get(b["id"], 0.0) / mva for b in buses],
    }


def _line_numbers(p: dict[str, Any], solution: bus_network.Solution, k: int) -> dict[str, float] | None:
    volts, flows = solution
    a, b, z = p["lines"][k]
    current = flows[k]
    if current is None or volts[a] is None or volts[b] is None:
        return None
    start = volts[a] * current.conjugate() * p["mva"]  # power going in at "from"
    end = -volts[b] * current.conjugate() * p["mva"]
    loss = abs(current) ** 2 * z * p["mva"]
    return {
        "p_from_mw": start.real, "q_from_mvar": start.imag, "p_to_mw": end.real, "q_to_mvar": end.imag,
        "current_a": abs(current) * p["amps"], "loss_mw": loss.real, "loss_mvar": loss.imag,
    }


def _totals(p: dict[str, Any], solution: bus_network.Solution, lit: set[int]) -> dict[str, float]:
    volts, flows = solution
    mva = p["mva"]
    supply = sum(
        (volts[0] * (flows[k] if a == 0 else -flows[k]).conjugate() for k, (a, b, _) in enumerate(p["lines"]) if 0 in (a, b)),
        0j,
    )
    loss = sum((abs(flows[k]) ** 2 * z for k, (a, _, z) in enumerate(p["lines"]) if a in lit), 0j)
    load = [p["load"][i] for i in lit]
    return {
        "supply_mw": supply.real * mva,
        "supply_mvar": supply.imag * mva,
        "load_mw": sum(max(s.real, 0) for s in load) * mva,
        "load_mvar": sum(s.imag for s in load) * mva,
        "generation_mw": sum(max(-s.real, 0) for s in load) * mva,
        "capacitor_mvar": sum(p["cap"][i] * abs(volts[i] or 0) ** 2 for i in lit) * mva,
        "loss_mw": loss.real * mva,
        "loss_mvar": loss.imag * mva,
    }


def _balance(t: dict[str, float], mva: float) -> dict[str, Any]:
    """Supply plus what is made locally must equal load plus losses."""
    mw = t["supply_mw"] + t["generation_mw"] - t["load_mw"] - t["loss_mw"]
    mvar = t["supply_mvar"] + t["capacitor_mvar"] - t["load_mvar"] - t["loss_mvar"]
    size = max(mva, abs(t["load_mw"]), abs(t["supply_mw"]), abs(t["supply_mvar"]))
    return {"ok": max(abs(mw), abs(mvar)) <= TOLERANCE * size, "mismatch_mw": mw, "mismatch_mvar": mvar}


def _limit(p: dict[str, Any], lit: set[int]) -> dict[str, Any]:
    """How far all the loads could grow together (wind and capacitors stay as they are)."""
    n, lines, cap = len(p["buses"]), p["lines"], p["cap"]
    grows = [i in lit and p["buses"][i]["kind"] != "wind" for i in range(n)]
    growing = [s if g else 0j for s, g in zip(p["load"], grows)]
    fixed = [0j if g else s for s, g in zip(p["load"], grows)]
    now = sum(s.real for s in growing) * p["mva"]
    none: dict[str, Any] = {"times": None, "load_mw": None, "status": "unchecked"}
    if not any(growing):
        return {**none, "message": "There is no load to grow."}
    k = bus_network.newton_limit(n, lines, fixed, growing, cap, LIMIT_END)
    if k is None or k <= 0:
        return {**none, "message": "Even with no load the voltage does not hold. Reduce the wind power or the capacitors."}
    if k >= LIMIT_END:
        return {**none, "message": "No collapse in sight: the loads are very small for this network."}

    def loads(times: float) -> list[complex]:
        return [f + times * g for f, g in zip(fixed, growing)]

    below, main = loads(k * (1 - LIMIT_MARGIN)), None
    second = bus_network.sweep(n, lines, below, cap)
    if second is not None:
        main = bus_network.newton(n, lines, below, cap)
    agree = (
        main is not None
        and all(a is None or (b is not None and abs(a - b) <= 10 * TOLERANCE) for a, b in zip(main[0], second[0]))
        and bus_network.sweep(n, lines, loads(k * (1 + LIMIT_MARGIN)), cap) is None
    )

    def number(value: float, unit: str) -> dict[str, Any]:
        out: dict[str, Any] = {"value": value, "unit": unit, "status": "verified" if agree else "unchecked"}
        if not agree:
            out["reason"] = "The second method does not confirm this limit."
        return out

    total = f", about {now * k:.3g} MW" if now > 0 else ""
    if k < 1:
        message = f"This is too much. All the loads together could reach only {k:.2f} times this{total}."
    else:
        message = f"All the loads could grow to {k:.2f} times this{total}, before the voltage collapses."
    return {
        "times": number(k, "times"),
        "load_mw": number(now * k, "MW"),
        "status": "verified" if agree else "unchecked",
        "message": message,
    }


def answer(diagram: dict[str, Any], *, limit: bool = False) -> dict[str, Any]:
    p = _problem(diagram)
    n, buses = len(p["buses"]), p["buses"]
    main = bus_network.newton(n, p["lines"], p["load"], p["cap"])
    second = bus_network.sweep(n, p["lines"], p["load"], p["cap"])
    lit = bus_network.reached(n, p["lines"])
    if second is not None and {i for i, v in enumerate(second[0]) if v is not None} != lit:
        second = None

    dark = [buses[i]["name"] for i in range(n) if i not in lit]
    dark_note = f" No power at: {', '.join(dark)}." if dark else ""
    out: dict[str, Any] = {
        "solved": main is not None,
        "status": "verified",
        "message": "",
        "tolerance_pu": TOLERANCE,
        "buses": [
            {"id": b["id"], "lit": p["at"][b["id"]] in lit, "v_pu": None, "v_kv": None, "angle_deg": None}
            for b in diagram["buses"]
        ],
        "lines": [],
        "totals": None,
        "unserved_mw": sum(max(p["load"][i].real, 0) for i in range(n) if i not in lit) * p["mva"],
        "balance": None,
        "lowest": None,
        "limit": None,
        "rule": "Only values with status 'verified' were checked a second way; quote anything else as unchecked.",
    }
    for line in diagram["lines"]:
        live = not line["open"] and p["at"][line["from"]] in lit
        out["lines"].append({
            "id": line["id"], "open": line["open"], "lit": live, "flows_towards": None,
            **dict.fromkeys(("p_from_mw", "q_from_mvar", "p_to_mw", "q_to_mvar", "current_a", "loss_mw", "loss_mvar")),
        })

    if main is None:
        out["message"] = COLLAPSE + dark_note
        if second is not None:
            out["status"] = "unchecked"
            out["reason"] = "The main method finds no answer but the second method does, so neither is shown."
        out["limit"] = _limit(p, lit)
        return out

    values: list[dict[str, Any]] = []

    def value(a: float, b: float | None, unit: str, scale: float) -> dict[str, Any]:
        values.append(_value(a, b, unit, scale))
        return values[-1]

    for row in out["buses"]:
        i = p["at"][row["id"]]
        if i not in lit:
            continue
        v, w = main[0][i], second and second[0][i]
        row["v_pu"] = value(abs(v), None if w is None else abs(w), "pu", 1)
        row["v_kv"] = value(abs(v) * p["kv"], None if w is None else abs(w) * p["kv"], "kV", p["kv"])
        row["angle_deg"] = value(
            math.degrees(cmath.phase(v)), None if w is None else math.degrees(cmath.phase(w)), "deg", math.degrees(1)
        )

    for row in out["lines"]:
        if not row["lit"]:
            continue
        k = p["closed"][row["id"]]
        a = _line_numbers(p, main, k)
        b = second and _line_numbers(p, second, k)
        for key, number in a.items():
            unit, scale = ("A", p["amps"]) if key == "current_a" else ("Mvar" if key.endswith("mvar") else "MW", p["mva"])
            row[key] = value(number, b[key] if b else None, unit, scale)
        # Which end the real power is heading for (None: nothing worth drawing).
        if abs(a["p_from_mw"] - a["p_to_mw"]) > 2e-6 * p["mva"]:
            row["flows_towards"] = "to" if a["p_from_mw"] > a["p_to_mw"] else "from"

    totals = _totals(p, main, lit)
    again = second and _totals(p, second, lit)
    out["totals"] = {
        key: value(number, again[key] if again else None, "Mvar" if key.endswith("mvar") else "MW", p["mva"])
        for key, number in totals.items()
    }
    out["balance"] = _balance(totals, p["mva"])
    if not out["balance"]["ok"]:
        for number in out["totals"].values():
            number.update(status="unchecked", reason=UNBALANCED)

    low = min((row for row in out["buses"] if row["v_pu"]), key=lambda row: row["v_pu"]["value"])
    out["lowest"] = {"bus": low["id"], "v_pu": low["v_pu"]}
    name = next(b["name"] for b in buses if b["id"] == low["id"])
    lowest = f" The lowest voltage is {low['v_pu']['value']:.3f} at {name}." if len(lit) > 1 else ""
    out["message"] = (dark_note.strip() if dark else "Everything has power.") + lowest

    bad = next((v for v in values if v["status"] != "verified"), None)
    if bad:
        out["status"], out["reason"] = "unchecked", bad["reason"]
    if limit:
        out["limit"] = _limit(p, lit)
    return out
