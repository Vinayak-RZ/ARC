"""Sequential timing: register-to-register setup/hold, ripple vs synchronous counters, FSM slack.

Pure, deterministic functions over a normalised ``seq`` dict (see ``parse_seq``).
Waveform values are 0, 1 or the string ``"x"`` (unknown / changing).
"""

from __future__ import annotations

import math
from typing import Any

from electrical_engineer.digital_studio.schema import StudioError

SEQ_SCHEMA = "arc.digital_seq.v1"
FSM_TIMING_SCHEMA = "arc.digital_fsm_timing.v1"
MAX_CYCLES = 64
MIN_BITS, MAX_BITS = 2, 5
_EPS = 6  # decimals kept on times
_TOL = 1e-9
DEFAULT_FF = {"tcq_ns": 1.0, "tsu_ns": 0.8, "th_ns": 0.5}


def _r(x: float) -> float | int:
    v = round(float(x), _EPS)
    return int(v) if v == int(v) else v


def _g(x: float) -> str:
    return f"{_r(x):g}"


def _num(raw: Any, default: float, where: str, *, lo: float = 0.0, hi: float = 1000.0) -> float:
    if raw is None:
        return float(default)
    try:
        v = float(raw)
    except (TypeError, ValueError) as exc:
        raise StudioError(f"{where} must be a number") from exc
    if not math.isfinite(v) or v < lo or v > hi:
        raise StudioError(f"{where} must be between {lo:g} and {hi:g}")
    return v


# --------------------------------------------------------------------------- parse


def _parse_ff(raw: Any) -> dict[str, float]:
    raw = raw if isinstance(raw, dict) else {}
    return {
        "tcq_ns": _r(_num(raw.get("tcq_ns"), DEFAULT_FF["tcq_ns"], "ff.tcq_ns")),
        "tsu_ns": _r(_num(raw.get("tsu_ns"), DEFAULT_FF["tsu_ns"], "ff.tsu_ns")),
        "th_ns": _r(_num(raw.get("th_ns"), DEFAULT_FF["th_ns"], "ff.th_ns")),
    }


def parse_seq(raw: Any) -> dict[str, Any]:
    """Normalise a ``seq`` object (idempotent); raises StudioError when invalid."""
    if not isinstance(raw, dict):
        raise StudioError("seq must be an object")
    kind = str(raw.get("kind") or "path")
    clock_raw = raw.get("clock") if isinstance(raw.get("clock"), dict) else {}
    if kind == "path":
        logic_raw = raw.get("logic") if isinstance(raw.get("logic"), dict) else {}
        tmin = _num(logic_raw.get("tmin_ns"), 1.0, "logic.tmin_ns")
        tmax = _num(logic_raw.get("tmax_ns"), 4.0, "logic.tmax_ns")
        if tmax < tmin:
            raise StudioError("logic.tmax_ns must be at least logic.tmin_ns")
        period = _num(clock_raw.get("period_ns"), 10.0, "clock.period_ns", lo=0.1)
        skew = _num(clock_raw.get("skew_ns"), 0.0, "clock.skew_ns", lo=-1000.0)
        if skew <= -period:
            raise StudioError("clock.skew_ns must be greater than minus the period")
        d_off = raw.get("d_offset_ns")
        d_off = None if d_off is None else _r(_num(d_off, 0.0, "d_offset_ns", lo=-1000.0))
        return {
            "kind": "path",
            "ff": _parse_ff(raw.get("ff")),
            "logic": {"tmin_ns": _r(tmin), "tmax_ns": _r(tmax)},
            "clock": {"period_ns": _r(period), "skew_ns": _r(skew)},
            "d_offset_ns": d_off,
        }
    if kind == "counter":
        try:
            bits = int(raw.get("bits") or 3)
        except (TypeError, ValueError) as exc:
            raise StudioError("bits must be an integer") from exc
        if not MIN_BITS <= bits <= MAX_BITS:
            raise StudioError(f"bits must be {MIN_BITS}..{MAX_BITS}")
        try:
            decode = int(raw.get("decode") if raw.get("decode") is not None else 2 ** (bits - 1))
        except (TypeError, ValueError) as exc:
            raise StudioError("decode must be an integer") from exc
        if not 0 <= decode < 2**bits:
            raise StudioError(f"decode must be 0..{2**bits - 1}")
        ff = _parse_ff({"tcq_ns": 2.0, "tsu_ns": 1.0, "th_ns": 0.5, **(raw.get("ff") or {})})
        return {
            "kind": "counter",
            "bits": bits,
            "ff": ff,
            "gate_tpd_ns": _r(_num(raw.get("gate_tpd_ns"), 1.5, "gate_tpd_ns")),
            "clock": {"period_ns": _r(_num(clock_raw.get("period_ns"), 20.0, "clock.period_ns", lo=0.1))},
            "decode": decode,
        }
    raise StudioError("seq.kind must be 'path' or 'counter'")


def _cycles(raw: Any, default: int) -> int:
    if raw is None:
        return default
    try:
        n = int(raw)
    except (TypeError, ValueError) as exc:
        raise StudioError("cycles must be an integer") from exc
    if not 1 <= n <= MAX_CYCLES:
        raise StudioError(f"cycles must be 1..{MAX_CYCLES}")
    return n


def _dedupe(events: list[list[Any]]) -> list[list[Any]]:
    out: list[list[Any]] = []
    for t, v in events:
        if out and out[-1][1] == v:
            continue
        out.append([_r(t), v])
    return out


def _clock_events(first: float, period: float, count: int, t_end: float) -> list[list[Any]]:
    ev: list[list[Any]] = [[0, 0]]
    for k in range(count):
        rise = first + k * period
        if rise > t_end + _TOL:
            break
        ev.append([_r(rise), 1])
        if rise + period / 2 <= t_end + _TOL:
            ev.append([_r(rise + period / 2), 0])
    return ev


# --------------------------------------------------------------------------- path


def analyze_path(seq: dict[str, Any], cycles: int | None = None) -> dict[str, Any]:
    s = parse_seq(seq)
    if s["kind"] != "path":
        raise StudioError("analyze_path needs a path seq")
    n_cyc = _cycles(cycles, 3)
    ff, lg = s["ff"], s["logic"]
    tcq, tsu, th = ff["tcq_ns"], ff["tsu_ns"], ff["th_ns"]
    tmin, tmax = lg["tmin_ns"], lg["tmax_ns"]
    period, skew = s["clock"]["period_ns"], s["clock"]["skew_ns"]
    d_off = s["d_offset_ns"]

    required = period + skew - tsu
    arrival = tcq + tmax
    setup_slack = required - arrival
    hold_slack = tcq + tmin - th - skew
    min_period = tcq + tmax + tsu - skew
    fmax = round(1000.0 / min_period, 1) if min_period > 0 else None

    n_edges = n_cyc + 1  # launch edges k = 1..N at k*T; capture edges j = 1..N at j*T + skew
    t_end = (n_edges + 1) * period + max(skew, 0.0)
    launches = [k * period for k in range(1, n_edges + 1)]
    captures = [j * period + skew for j in range(1, n_edges + 1)]

    # D2 as a right-continuous function of time: 0, 1 or "x".
    if d_off is None:
        contam = [(t + tcq + tmin, t + tcq + tmax) for t in launches]
        settle = [t + tcq + tmax for t in launches]

        def d2(t: float) -> Any:
            for a, b in contam:
                if a - _TOL <= t < b - _TOL and b > a + _TOL:
                    return "x"
            k = 0
            for i, st in enumerate(settle, start=1):
                if st <= t + _TOL:
                    k = i
            return k % 2

        bps = sorted({a for a, b in contam if b > a + _TOL} | set(settle))
    else:
        changes = [e + d_off for e in captures]

        def d2(t: float) -> Any:
            k = 0
            for i, c in enumerate(changes, start=1):
                if c <= t + _TOL:
                    k = i
            return k % 2

        bps = sorted(changes)

    d2_events = [[0, d2(0.0)]]
    for p in bps:
        if _TOL < p <= t_end + _TOL:
            d2_events.append([p, d2(p)])
    d2_events = _dedupe(d2_events)

    def window_violated(e: float) -> bool:
        lo, hi = e - tsu, e + th
        if hi - lo <= _TOL:
            return False
        v0 = d2(lo)
        if v0 == "x":
            return True
        return any(d2(p) != v0 for p in bps if lo + _TOL < p < hi - _TOL)

    sim_violated = [window_violated(e) for e in captures]

    # Q1: toggle source. Q2: samples D2 at each capture edge.
    q1 = _dedupe([[0, 0]] + [[t + tcq, (k % 2)] for k, t in enumerate(launches, start=1)])
    q2_raw: list[list[Any]] = [[0, 0]]
    for e, bad in zip(captures, sim_violated, strict=True):
        q2_raw.append([e + tcq, "x" if bad else d2(e - tsu)])
    q2 = _dedupe(q2_raw)

    # Analytic prediction (independent of the simulation above).
    violations: list[dict[str, Any]] = []
    predicted: list[bool] = []
    for j, e in enumerate(captures, start=1):
        bad = False
        if d_off is None:
            if j >= 2 and setup_slack < -_TOL:
                violations.append({"edge_ns": _r(e), "kind": "setup", "by_ns": _r(-setup_slack)})
                bad = True
            if hold_slack < -_TOL:
                violations.append({"edge_ns": _r(e), "kind": "hold", "by_ns": _r(-hold_slack)})
                bad = True
        elif -tsu + _TOL < d_off < th - _TOL:
            if d_off <= 0:
                violations.append({"edge_ns": _r(e), "kind": "setup", "by_ns": _r(d_off + tsu)})
            else:
                violations.append({"edge_ns": _r(e), "kind": "hold", "by_ns": _r(th - d_off)})
            bad = True
        predicted.append(bad)
    agree = predicted == sim_violated
    seen = sum(sim_violated)
    checks = [
        {
            "id": "slack_matches_simulation",
            "ok": agree,
            "detail": (
                f"analytic slacks predict {sum(predicted)} violated capture edge(s) of "
                f"{len(captures)}; the waveform simulation saw {seen}"
            ),
        }
    ]

    waveforms = {
        "t_end_ns": _r(t_end),
        "signals": [
            {"id": "CLK1", "kind": "clock", "events": _clock_events(period, period, n_edges, t_end)},
            {"id": "CLK2", "kind": "clock", "events": _clock_events(period + skew, period, n_edges, t_end)},
            {"id": "Q1", "kind": "data", "events": [e for e in q1 if e[0] <= t_end + _TOL]},
            {"id": "D2", "kind": "data", "events": [e for e in d2_events if e[0] <= t_end + _TOL]},
            {"id": "Q2", "kind": "data", "events": [e for e in q2 if e[0] <= t_end + _TOL]},
        ],
        "windows": [
            {"edge_ns": _r(e), "t_open_ns": _r(e - tsu), "t_close_ns": _r(e + th), "violated": bad}
            for e, bad in zip(captures, sim_violated, strict=True)
        ],
    }
    out: dict[str, Any] = {
        "ok": True,
        "unchecked": not all(c["ok"] for c in checks),
        "schema": SEQ_SCHEMA,
        "kind": "path",
        "setup": {
            "slack_ns": _r(setup_slack),
            "required_ns": _r(required),
            "arrival_ns": _r(arrival),
            "ok": setup_slack >= -_TOL,
            "formula": (
                f"T + skew - tsu - (tcq + tmax) = {_g(period)} + {_g(skew)} - {_g(tsu)} - "
                f"({_g(tcq)} + {_g(tmax)}) = {_g(setup_slack)}"
            ),
        },
        "hold": {
            "slack_ns": _r(hold_slack),
            "ok": hold_slack >= -_TOL,
            "formula": (
                f"tcq + tmin - th - skew = {_g(tcq)} + {_g(tmin)} - {_g(th)} - {_g(skew)} "
                f"= {_g(hold_slack)}"
            ),
            "depends_on_period": False,
            "fixable_by_slower_clock": False,
        },
        "fmax_mhz": fmax,
        "min_period_ns": _r(min_period),
        "window": {"open_ns": _r(-tsu), "close_ns": _r(th)},
        "waveforms": waveforms,
        "violations": violations,
        "checks": checks,
        "d_offset_ns": d_off,
    }
    if d_off is not None:
        out["manual"] = {
            "d_offset_ns": d_off,
            "in_window": bool(-tsu + _TOL < d_off < th - _TOL),
            "note": "D at FF2 is forced to change d_offset_ns after each FF2 capture edge",
        }
    return out


# ------------------------------------------------------------------------ counter


def _toggle_times(kind: str, bits: int, period: float, tcq: float, cycles: int) -> list[list[float]]:
    edges = [k * period for k in range(1, cycles + 1)]
    toggles: list[list[float]] = []
    if kind == "ripple":
        cur = [e + tcq for e in edges]
        for _ in range(bits):
            toggles.append(cur)
            falls = [t for i, t in enumerate(cur) if i % 2 == 1]  # starts at 0: 1st toggle rises
            cur = [t + tcq for t in falls]
        return toggles
    for b in range(bits):
        mask = (1 << b) - 1
        toggles.append(
            [e + tcq for k, e in enumerate(edges) if ((k) & mask) == mask]  # count_before = k
        )
    return toggles


def _bit_events(times: list[float]) -> list[list[Any]]:
    ev: list[list[Any]] = [[0, 0]]
    v = 0
    for t in sorted(times):
        v ^= 1
        ev.append([_r(t), v])
    return ev


def _count_at(toggles: list[list[float]], t: float, *, strict: bool = False) -> int:
    n = 0
    for b, ts in enumerate(toggles):
        c = sum(1 for x in ts if (x < t - _TOL if strict else x <= t + _TOL))
        n |= (c % 2) << b
    return n


def _counter_side(
    kind: str, s: dict[str, Any], cycles: int
) -> dict[str, Any]:
    bits, tcq = s["bits"], s["ff"]["tcq_ns"]
    g, period, decode = s["gate_tpd_ns"], s["clock"]["period_ns"], s["decode"]
    toggles = _toggle_times(kind, bits, period, tcq, cycles)
    t_end = (cycles + 1) * period
    edges = [k * period for k in range(1, cycles + 1)]
    all_bp = sorted({t for ts in toggles for t in ts})

    # Count timeline and per-edge transients.
    transients: list[dict[str, Any]] = []
    glitches: list[dict[str, Any]] = []
    for k, e in enumerate(edges):
        nxt = edges[k + 1] if k + 1 < len(edges) else float("inf")
        win = [p for p in all_bp if e - _TOL <= p < nxt - _TOL]
        if not win:
            continue
        seq_counts = [_count_at(toggles, p) for p in win]
        starts = list(win)
        merged: list[tuple[float, int]] = []
        for p, c in zip(starts, seq_counts, strict=True):
            if merged and merged[-1][1] == c:
                continue
            merged.append((p, c))
        if len(merged) < 2:
            continue
        frm = _count_at(toggles, e, strict=True)
        passes = [c for _, c in merged[:-1]]
        decs = []
        for i, (p, c) in enumerate(merged[:-1]):
            if c == decode:
                decs.append({"t_start_ns": _r(p + g), "t_end_ns": _r(merged[i + 1][0] + g)})
        transients.append(
            {
                "edge_ns": _r(e),
                "from": frm,
                "to": merged[-1][1],
                "passes_through": passes,
                "dec_glitches": decs,
            }
        )
        for d in decs:
            glitches.append({"signal": "DEC", **d, "count_seen": decode})

    # Waveforms. DEC = AND decoder with transport delay g.
    dec_ev: list[list[Any]] = [[0, 1 if decode == 0 else 0]]
    for p in all_bp:
        dec_ev.append([p + g, 1 if _count_at(toggles, p) == decode else 0])
    dec_ev = _dedupe(dec_ev)
    signals = [{"id": "CLK", "kind": "clock", "events": _clock_events(period, period, cycles, t_end)}]
    for b, ts in enumerate(toggles):
        signals.append({"id": f"Q{b}", "kind": "data", "events": _bit_events(ts)})
    signals.append({"id": "DEC", "kind": "data", "events": dec_ev})
    for sig in signals:
        sig["events"] = [e for e in sig["events"] if e[0] <= t_end + _TOL]
    timeline: list[list[Any]] = []
    prev_t, prev_c = 0.0, 0
    for p in all_bp:
        c = _count_at(toggles, p)
        if c == prev_c:
            continue
        timeline.append([_r(prev_t), _r(p), prev_c])
        prev_t, prev_c = p, c
    timeline.append([_r(prev_t), _r(t_end), prev_c])
    side = {
        "waveforms": {"t_end_ns": _r(t_end), "signals": signals},
        "transients": transients,
        "glitches": glitches,
        "count_timeline": timeline,
    }
    return side


def analyze_counter(seq: dict[str, Any], cycles: int | None = None) -> dict[str, Any]:
    s = parse_seq(seq)
    if s["kind"] != "counter":
        raise StudioError("analyze_counter needs a counter seq")
    bits, tcq, tsu = s["bits"], s["ff"]["tcq_ns"], s["ff"]["tsu_ns"]
    g, period = s["gate_tpd_ns"], s["clock"]["period_ns"]
    n_cyc = _cycles(cycles, 2**bits + 1)

    rip_min = bits * tcq + g + tsu
    sync_min = tcq + max(bits - 2, 0) * g + tsu
    ripple = _counter_side("ripple", s, n_cyc)
    sync = _counter_side("sync", s, n_cyc)
    chain = f" + {bits - 2}*{_g(g)}" if bits > 2 else ""
    rip_fail = period < rip_min - _TOL
    sync_fail = period < sync_min - _TOL
    ripple.update(
        {
            "settle_ns": _r(bits * tcq),
            "min_period_ns": _r(rip_min),
            "fmax_mhz": round(1000.0 / rip_min, 1),
            "critical": f"CLK -> Q0 -> ... -> Q{bits - 1} ripple -> decoder -> register setup",
            "formula": (
                f"bits*tcq + gate_tpd + tsu = {bits}*{_g(tcq)} + {_g(g)} + {_g(tsu)} = {_g(rip_min)}"
            ),
            "fails": rip_fail,
            "reason": (
                f"period {_g(period)} ns is shorter than the ripple chain plus decoder "
                f"({_g(rip_min)} ns): the count never settles before the next edge"
                if rip_fail
                else None
            ),
        }
    )
    sync.update(
        {
            "settle_ns": _r(tcq),
            "min_period_ns": _r(sync_min),
            "fmax_mhz": round(1000.0 / sync_min, 1),
            "critical": (
                f"Q0 -> AND chain -> T{bits - 1} -> FF{bits - 1} setup"
                if bits > 2
                else "Q0 -> T1 -> FF1 setup"
            ),
            "formula": (
                f"tcq + (bits-2)*gate_tpd + tsu = {_g(tcq)}{chain} + {_g(tsu)} = {_g(sync_min)}"
            ),
            "fails": sync_fail,
            "reason": (
                f"period {_g(period)} ns is shorter than the AND-chain path ({_g(sync_min)} ns): "
                "a toggle input is not settled when the clock arrives"
                if sync_fail
                else None
            ),
        }
    )

    # Counts check: sample the settled count of each cycle against the expected sequence.
    checks = []
    for name, kind, min_p, settle in (
        ("ripple", "ripple", rip_min, bits * tcq),
        ("sync", "sync", sync_min, tcq),
    ):
        t_chk = period if period >= min_p - _TOL else max(period, 2 * min_p)
        tog = _toggle_times(kind, bits, t_chk, tcq, n_cyc)
        got = [_count_at(tog, k * t_chk + settle + _TOL) for k in range(1, n_cyc + 1)]
        want = [k % 2**bits for k in range(1, n_cyc + 1)]
        checks.append((name, got == want, got, want))
    ok = all(c[1] for c in checks)
    top_checks = [
        {
            "id": "counts_correct",
            "ok": ok,
            "detail": (
                f"both counters read 0..{2**bits - 1} then wrap, sampled after settling each cycle"
                if ok
                else "; ".join(f"{n}: got {g_} want {w}" for n, good, g_, w in checks if not good)
            ),
        }
    ]
    return {
        "ok": True,
        "unchecked": not ok,
        "schema": SEQ_SCHEMA,
        "kind": "counter",
        "bits": bits,
        "decode": s["decode"],
        "period_ns": _r(period),
        "ripple": ripple,
        "sync": sync,
        "checks": top_checks,
    }


def analyze(seq: Any, cycles: Any = None) -> dict[str, Any]:
    s = parse_seq(seq)
    return analyze_path(s, cycles) if s["kind"] == "path" else analyze_counter(s, cycles)


# ----------------------------------------------------------------------- FSM slack


def _parse_sop(sop: str) -> list[list[tuple[str, bool]]] | None:
    """'Q0·x' + Q1' -> [[('Q0', True), ('x', False)], [('Q1', False)]]; None when constant."""
    sop = sop.strip()
    if sop in ("0", "1"):
        return None
    terms = []
    for chunk in sop.split(" + "):
        lits = []
        for tok in chunk.split("·"):
            tok = tok.strip()
            neg = tok.endswith("'")
            lits.append((tok[:-1] if neg else tok, not neg))
        terms.append(lits)
    return terms


def _logic_delays(
    terms: list[list[tuple[str, bool]]], gates: dict[str, float]
) -> tuple[float, float, list[str], list[str]]:
    """(max_ns, min_ns, levels, source) for a two-level SOP."""
    n_not, n_and, n_or = gates["not_ns"], gates["and_ns"], gates["or_ns"]
    multi = len(terms) > 1
    worst = (-1.0, [], [])
    best = math.inf
    for term in terms:
        has_neg = any(not pos for _, pos in term)
        and_d = n_and if len(term) > 1 else 0.0
        d = (n_not if has_neg else 0.0) + and_d
        if d > worst[0] + _TOL:
            lits = [f"{n}'" for n, pos in term if not pos] or [term[0][0]]
            levels = (["NOT"] if has_neg else []) + (["AND"] if len(term) > 1 else [])
            src = [f"{lits[0]} (NOT)"] if has_neg else [lits[0]]
            if len(term) > 1:
                src.append("AND")
            worst = (d, levels, src)
        shortest = min((0.0 if pos else n_not) + and_d for _, pos in term)
        best = min(best, shortest)
    levels = list(worst[1]) + (["OR"] if multi else [])
    src = list(worst[2]) + (["OR"] if multi else [])
    return worst[0] + (n_or if multi else 0.0), best + (n_or if multi else 0.0), levels, src


def fsm_slack(diagram: dict[str, Any], params: dict[str, Any] | None = None) -> dict[str, Any]:
    from electrical_engineer.digital_studio.design import design_fsm

    p = params if isinstance(params, dict) else {}
    ff = _parse_ff({"tcq_ns": 1.0, "tsu_ns": 0.8, "th_ns": 0.4, **(p.get("ff") or {})})
    graw = p.get("gates") if isinstance(p.get("gates"), dict) else {}
    gates = {
        "not_ns": _r(_num(graw.get("not_ns"), 0.5, "gates.not_ns")),
        "and_ns": _r(_num(graw.get("and_ns"), 1.2, "gates.and_ns")),
        "or_ns": _r(_num(graw.get("or_ns"), 1.2, "gates.or_ns")),
    }
    f_clk = _num(p.get("f_clk_mhz"), 100.0, "f_clk_mhz", lo=0.001, hi=100000.0)
    period = 1000.0 / f_clk
    design = design_fsm(diagram, str(p.get("encoding") or "binary"))
    machine = design.get("machine_type")
    tcq, tsu, th = ff["tcq_ns"], ff["tsu_ns"], ff["th_ns"]
    base: dict[str, Any] = {
        "ok": True,
        "unchecked": True,
        "schema": FSM_TIMING_SCHEMA,
        "encoding": design["encoding"]["kind"],
        "period_ns": _r(period),
        "f_clk_mhz": _r(f_clk),
        "ff": ff,
        "gates": gates,
        "assumptions": [
            "two-level SOP per D input (and per Mealy output), one NOT per complemented literal",
            "state bits and inputs are launched by flip-flops with the same clock (arrive at tcq)",
            "no clock skew; AND/OR gates have the delays given, wires are ideal",
        ],
        "paths": [],
        "worst": None,
        "fmax_mhz": None,
        "min_period_ns": None,
        "hold": None,
        "checks": list(design["checks"]),
    }
    if not design["equations"]:
        return base

    paths: list[dict[str, Any]] = []
    hold_slacks: list[float] = []
    for eq in design["equations"]:
        if eq["kind"] == "output" and machine != "mealy":
            continue  # Moore outputs are not on a register-to-register path
        terms = _parse_sop(eq["sop"])
        if terms is None:
            lmax, lmin, levels, src = 0.0, 0.0, [], ["constant"]
        else:
            lmax, lmin, levels, src = _logic_delays(terms, gates)
        arrival = tcq + lmax
        required = period - tsu
        paths.append(
            {
                "target": eq["target"],
                "kind": eq["kind"],
                "sop": eq["sop"],
                "levels": levels,
                "logic_ns": _r(lmax),
                "arrival_ns": _r(arrival),
                "required_ns": _r(required),
                "slack_ns": _r(required - arrival),
                "critical": False,
                "source": " -> ".join([*src, eq["target"]]),
            }
        )
        hold_slacks.append(tcq + lmin - th)
    if not paths:
        return base
    worst = min(paths, key=lambda q: q["slack_ns"])
    worst["critical"] = True
    min_period = max(q["arrival_ns"] for q in paths) + tsu
    hold = min(hold_slacks)
    base.update(
        {
            "unchecked": not all(c["ok"] for c in base["checks"]),
            "paths": paths,
            "worst": {"target": worst["target"], "slack_ns": worst["slack_ns"]},
            "fmax_mhz": round(1000.0 / min_period, 1),
            "min_period_ns": _r(min_period),
            "hold": {
                "slack_ns": _r(hold),
                "ok": hold >= -_TOL,
                "formula": f"tcq + shortest logic - th = {_g(hold)} ns",
            },
        }
    )
    return base
