"""The curves that go with a solved problem, drawn from the numbers of that problem.

A curve is made only when its numbers are given. No figure is better than a figure of another
problem, so a builder returns ``[]`` when it has nothing true to show, and ``curves_for`` turns a
missing or impossible input into ``[]`` as well.
"""

from __future__ import annotations

import cmath
import itertools
import logging
import math
from collections.abc import Callable
from typing import Any

from electrical_engineer.engines.rectifier_waveforms import (
    sample_waveform as rectifier_sample_waveform,
)
from electrical_engineer.engines.solvers import power as _power
from electrical_engineer.engines.solvers.spec import SolverSpec, build_kwargs
from electrical_engineer.visual_kit.diagram_validate import MAX_POINTS
from electrical_engineer.visual_kit.drawings import number

_LOG = logging.getLogger(__name__)

Problem = dict[str, Any]
Panel = dict[str, Any]
Points = list[list[float]]
_STYLES = ("primary", "secondary", "positive", "muted-dashed")


def _cap(points: Points) -> Points:
    step = max(1, math.ceil(len(points) / MAX_POINTS))
    return points[::step]


def curve(f: Callable[[float], float], start: float, stop: float, n: int = 300, *, log: bool = False) -> Points:
    if log:
        return [[x, f(x)] for x in (start * (stop / start) ** (i / (n - 1)) for i in range(n))]
    return [[x, f(x)] for x in (start + (stop - start) * i / (n - 1) for i in range(n))]


def plot(title: str, x: tuple[str, str], y: tuple[str, str], *series: tuple[Any, ...], **more: Any) -> Panel:
    """``x`` and ``y`` are (name, unit). Each series is (name, points) with an optional dict of extras."""
    log = more.pop("log", "")
    rows = []
    for n, (label, points, *extra) in enumerate(series):
        rows.append({"id": f"s{n}", "label": label, "style": _STYLES[n % 4], "points": _cap(points)} | (extra[0] if extra else {}))
    return {
        "kind": "waveform",
        "title": title,
        "x": {"label": x[0], "unit": x[1], "scale": "log" if "x" in log else "linear"},
        "y": {"label": y[0], "unit": y[1], "scale": "log" if "y" in log else "linear"},
        "series": rows,
    } | {k: v for k, v in more.items() if v}


def _mark(x: float, label: str) -> dict[str, Any]:
    return {"x": x, "label": label}


def _solve(specs: dict[str, SolverSpec], name: str, p: Problem) -> dict[str, Any]:
    return specs[name].fn(**build_kwargs(specs[name], p))


def curves_for(build: Callable[[Problem], list[Panel]], p: Problem) -> list[Panel]:
    try:
        return build(p)
    except (KeyError, TypeError, ValueError, ArithmeticError) as exc:
        _LOG.info("no figure from %s: %r", getattr(build, "__name__", "figure"), exc)
        return []


# --- circuits and measurements ------------------------------------------------------------------


def bridge(p: Problem) -> list[Panel]:
    r1, r2, r3 = (number(p, k) for k in ("r1", "r2", "r3"))
    if str(p.get("bridge") or "wheatstone") != "wheatstone" or not (r1 and r2 and r3):
        return []
    balance = r2 * r3 / r1
    left = r3 / (r1 + r3)
    points = curve(lambda rx: 1000 * (left - rx / (r2 + rx)), 0, 2 * balance, 201)
    return [
        plot(
            "Detector voltage as Rx changes",
            ("Rx", "Ω"),
            ("Detector", "mV per volt of supply"),
            ("", points),
            markers=[_mark(balance, "balance")],
            hlines=[{"y": 0, "label": "zero"}],
        )
    ]


def rlc_step(p: Problem) -> list[Panel]:
    from electrical_engineer.engines.rlc_transient import series_rlc_step

    r, l, c, v = (number(p, *k) for k in (("r_ohm", "r"), ("l_h", "l"), ("c_f", "c"), ("v_step", "vin")))
    if r is None or not l or not c or not v:
        return []
    out = series_rlc_step(r, l, c, v)
    end = 1e3 * max(1.6 * (out["settling_time_2pct_s"] or 0), 12 / out["omega_n_rad_s"])
    points = [[t, vc] for t, vc in out["vc_trace_ms"] if t <= end]
    return [plot("Capacitor voltage after the step", ("Time", "ms"), ("vC", "V"), ("vC", points), hlines=[{"y": v, "label": "supply"}])]


def max_power(p: Problem) -> list[Panel]:
    vth, rth = number(p, "vth_rms"), number(p, "rth")
    if not vth or not rth:
        return []
    points = curve(lambda rl: vth**2 * rl / (rth + rl) ** 2, 0, 4 * rth)
    return [plot("Power in the load", ("Load resistance", "Ω"), ("P", "W"), ("P", points), markers=[_mark(rth, "RL = Rth")])]


def resonance(p: Problem) -> list[Panel]:
    r, l, c = (number(p, k) for k in "rlc")
    if not r or not l or not c:
        return []
    f0 = 1 / (2 * math.pi * math.sqrt(l * c))

    def size(f: float) -> float:
        x_l, x_c = 2 * math.pi * f * l, 1 / (2 * math.pi * f * c)
        if str(p.get("config") or "series") == "series":
            return math.hypot(r, x_l - x_c)
        return 1 / math.hypot(1 / r, 1 / x_c - 1 / x_l)

    points = curve(size, f0 / 10, f0 * 10, 401, log=True)
    return [plot("Impedance against frequency", ("Frequency", "Hz"), ("|Z|", "Ω"), ("|Z|", points), log="xy", markers=[_mark(f0, "f₀")])]


# --- signals --------------------------------------------------------------------------------------


def _stems(values: list[float], xs: list[float] | None = None) -> tuple[str, Points, dict[str, bool]]:
    return "", [[x, y] for x, y in zip(xs or list(range(len(values))), values, strict=True)], {"stems": True}


def fourier(p: Problem) -> list[Panel]:
    from electrical_engineer.engines.solvers.signals import fourier_series_std

    out = fourier_series_std(
        str(p.get("waveform") or "square"),
        number(p, "amplitude") or 1.0,
        number(p, "f0_hz") or 50.0,
        number(p, "n_harmonics") or 9.0,
    )
    rows, f0 = out["harmonics"], float(out["f0_hz"])

    def total(t_ms: float) -> float:
        w = 2 * math.pi * f0 * t_ms / 1e3
        return float(out["a0"]) + sum(h["an"] * math.cos(h["n"] * w) + h["bn"] * math.sin(h["n"] * w) for h in rows)

    return [
        plot(f"Sum of the first {len(rows)} harmonics", ("Time", "ms"), ("f(t)", ""), ("", curve(total, 0, 2e3 / f0, 600))),
        plot("Size of each harmonic", ("Harmonic", ""), ("Size", ""), _stems([h["cn"] for h in rows], [h["n"] for h in rows])),
    ]


def convolution(p: Problem) -> list[Panel]:
    from electrical_engineer.engines.solvers.signals import dt_convolution

    if not isinstance(p.get("x"), list) or not isinstance(p.get("h"), list):
        return []
    rows = {"x[n]": p["x"], "h[n]": p["h"], "y[n] = x[n] ∗ h[n]": dt_convolution(p["x"], p["h"])["y"]}
    return [plot(name, ("n", ""), (name[:4], ""), _stems([float(v) for v in values])) for name, values in rows.items()]


def dft(p: Problem) -> list[Panel]:
    from electrical_engineer.engines.solvers.signals import dft_spectrum

    if not isinstance(p.get("samples"), list):
        return []
    out = dft_spectrum([float(v) for v in p["samples"]], number(p, "fs_hz") or 1.0)
    return [plot("Spectrum of the samples", ("Frequency", "Hz"), ("|X|", ""), _stems(out["magnitude"], out["freqs_hz"]))]


def aliasing(p: Problem) -> list[Panel]:
    f, fs = number(p, "f_signal_hz"), number(p, "fs_hz")
    if not f or not fs:
        return []
    alias = f - fs * round(f / fs)  # signed: a folded tone may run backwards
    stop = min(2 / abs(alias) if abs(alias) > 1e-9 * fs else 10 / fs, 40 / f, 60 / fs)
    unit, scale = ("ms", 1e3) if stop < 1 else ("s", 1.0)

    def wave(freq: float) -> Points:
        n = min(MAX_POINTS, max(300, int(40 * abs(freq) * stop)))
        return [[t * scale, y] for t, y in curve(lambda t: math.sin(2 * math.pi * freq * t), 0, stop, n)]

    taken = [[n / fs * scale, math.sin(2 * math.pi * f * n / fs)] for n in range(int(stop * fs + 1e-9) + 1)]
    series = [("signal", wave(f)), ("samples", taken, {"dots": True})]
    if abs(alias) < f * (1 - 1e-9):
        series.insert(1, ("alias", wave(alias)))
    return [plot("The signal, its samples and the wave they show", ("Time", unit), ("x", ""), *series)]


def laplace(p: Problem) -> list[Panel]:
    from electrical_engineer.engines.solvers.signals import laplace_inverse_pf

    num, den = p.get("num"), p.get("den")
    if not isinstance(num, list) or not isinstance(den, list):
        return []
    num, den = [float(v) for v in num], [float(v) for v in den]
    points = curve(lambda t: laplace_inverse_pf(num, den, t)["f_t"], 0, 3 * max(1.0, number(p, "t_eval") or 1.0), 121)
    asked = number(p, "t_eval")
    return [plot("f(t)", ("Time", "s"), ("f(t)", ""), ("f(t)", points), markers=[_mark(asked, f"t = {asked:g}")] if asked else None)]


# --- control ---------------------------------------------------------------------------------------


def second_order(p: Problem) -> list[Panel]:
    zeta, wn = number(p, "zeta"), number(p, "wn")
    if zeta is None or not wn or not 0 < zeta < 1:
        return []
    root = math.sqrt(1 - zeta**2)
    wd = wn * root

    def y(t: float) -> float:
        return 1 - math.exp(-zeta * wn * t) * (math.cos(wd * t) + zeta / root * math.sin(wd * t))

    points = curve(y, 0, min(6 / (zeta * wn), 60 / wn), 500)
    return [plot("Step response", ("Time", "s"), ("Output", ""), ("", points), markers=[_mark(math.pi / wd, "peak")], hlines=[{"y": 1, "label": "final"}])]


def reaction_curve(p: Problem) -> list[Panel]:
    k, lag, tau = (number(p, key) for key in ("k_plant", "l_s", "t_s"))
    if not k or not lag or not tau:
        return []
    points = curve(lambda t: k * (1 - math.exp(-(t - lag) / tau)) if t > lag else 0.0, 0, lag + 5 * tau, 400)
    marks = [_mark(lag, "L"), _mark(lag + tau, "L + T")]
    return [plot("What the plant does after a unit step", ("Time", "s"), ("Output", ""), ("", points), markers=marks, hlines=[{"y": k, "label": "K"}])]


def compensated(p: Problem, solver: str) -> list[Panel]:
    """Loop gain and phase before and after the compensator the solver designed."""
    from electrical_engineer.engines.solvers.control import SPECS

    num, den = p.get("num"), p.get("den")
    if not isinstance(num, list) or not isinstance(den, list):
        return []
    out = _solve(SPECS, solver, p)
    gain = number(p, "kv_target") if solver == "lead_compensator" else None
    gain = gain if gain is not None else (number(p, "k") or 1.0)
    tau, wm = out["tau_s"], out["wm_rad_s"]
    top, bottom = (out["alpha"] * tau, tau) if solver == "lead_compensator" else (tau, out["beta"] * tau)

    def poly(coeffs: list[Any], s: complex) -> complex:
        total = 0j
        for c in coeffs:
            total = total * s + float(c)
        return total

    def loop(w: float) -> complex:
        return gain * poly(num, 1j * w) / poly(den, 1j * w)

    def fixed(w: float) -> complex:
        return loop(w) * (1j * w * top + 1) / (1j * w * bottom + 1)

    def phase(g: Callable[[float], complex]) -> Points:
        rows: Points = []
        for w, deg in curve(lambda w: math.degrees(cmath.phase(g(w))), wm / 1000, wm * 100, 500, log=True):
            last = rows[-1][1] if rows else min(deg, deg - 360, key=lambda d: abs(d + 90))
            rows.append([w, deg - 360 * round((deg - last) / 360)])
        return [r for r in rows if r[0] >= wm / 100]

    def size(g: Callable[[float], complex]) -> Points:
        return curve(lambda w: 20 * math.log10(max(abs(g(w)), 1e-12)), wm / 100, wm * 100, 400, log=True)

    x = ("Frequency", "rad/s")
    return [
        plot("Loop gain", x, ("Gain", "dB"), ("before", size(loop)), ("after", size(fixed)), log="x", hlines=[{"y": 0, "label": "0 dB"}]),
        plot("Loop phase", x, ("Phase", "deg"), ("before", phase(loop)), ("after", phase(fixed)), log="x", hlines=[{"y": -180, "label": "−180°"}]),
    ]


# --- power electronics -------------------------------------------------------------------------------


def rectifier(p: Problem, phases: int) -> list[Panel]:
    from electrical_engineer.engines.solvers.power_electronics import SPECS

    topology = str(p.get("topology") or "full")
    name = {"full": f"full{phases}", "half": f"hw{phases}", "semi": f"semi{phases}"}.get(topology, topology)
    mean = _solve(SPECS, f"rectifier_{phases}ph", p)["Vo_V"]
    if name == "full1" and p.get("load") == "continuous":
        # Smooth current keeps each pair on until the next is fired, so the voltage goes below zero.
        peak, alpha = math.sqrt(2) * float(p["v_rms"]), float(p["alpha_deg"])
        points = curve(lambda d: peak * math.sin(math.radians((d - alpha) % 180 + alpha)), 0, 360, 721)
    else:
        points = rectifier_sample_waveform({**p, "topology": name, "load": p.get("load") or "R"}, 720)
    drawn = sum(y for _, y in points) / len(points)
    if abs(drawn - mean) > 0.02 * max(abs(y) for _, y in points):
        return []  # the overlap of the source inductance is in the answer but not in this curve
    return [plot("Output voltage over one cycle", ("Angle ωt", "deg"), ("vo", "V"), ("vo", points), hlines=[{"y": mean, "label": "average"}])]


def _inductor_current(mean: float, ripple: float, duty: float, fs: float) -> list[Panel]:
    low, high, period = mean - ripple / 2, mean + ripple / 2, 1e6 / fs
    if low < 0:  # the current would stop in every period, which these formulas do not cover
        return []
    points = [[(n + at) * period, y] for n in range(2) for at, y in ((0, low), (duty, high))] + [[2 * period, low]]
    marks = [_mark(duty * period, "S opens"), _mark(period, "S closes")]
    return [plot("Inductor current, two switching periods", ("Time", "µs"), ("iL", "A"), ("iL", points), markers=marks, hlines=[{"y": mean, "label": "average"}])]


def converter(p: Problem, solver: str) -> list[Panel]:
    from electrical_engineer.engines.solvers.power_electronics import SPECS

    out = _solve(SPECS, solver, p)
    duty, load = float(p["d"]), float(p["r"])
    return _inductor_current(abs(out["Vo_V"]) / load / (1 - duty), out["delta_iL_A"], duty, float(p["fs"]))


def buck(p: Problem) -> list[Panel]:
    vin, vout, l, fs, load = (number(p, k) for k in ("vin", "vout", "l", "fs", "i_out"))
    if not vin or not vout or not l or not fs or not load or vout >= vin:
        return []
    duty = vout / vin
    return _inductor_current(load, (vin - vout) * duty / (l * fs), duty, fs)


def six_step(p: Problem) -> list[Panel]:
    vdc = number(p, "vdc")
    if not vdc:
        return []
    levels = [(0, vdc), (120, 0.0), (180, -vdc), (300, 0.0), (360, 0.0)]
    steps = [[float(x), y] for (a, y), (b, _) in itertools.pairwise(levels) for x in (a, b)]
    peak = 2 * math.sqrt(3) / math.pi * vdc
    first = curve(lambda d: peak * math.sin(math.radians(d + 30)), 0, 360, 361)
    return [plot("Line voltage over one cycle", ("Angle ωt", "deg"), ("vab", "V"), ("vab", steps), ("sine part", first))]


def spwm(p: Problem) -> list[Panel]:
    ma, mf = number(p, "ma"), number(p, "mf")
    if not ma or not mf:
        return []
    corners = [[0.0, 0.0]] + [[90 * (2 * n + 1) / mf, (-1.0) ** n] for n in range(round(2 * mf))] + [[360.0, 0.0]]
    wanted = curve(lambda d: ma * math.sin(math.radians(d)), 0, 360, 361)
    return [plot("The switches change where the two waves cross", ("Angle ωt", "deg"), ("Size", ""), ("wanted", wanted), ("carrier", corners))]


# --- machines -----------------------------------------------------------------------------------------


def torque_slip(p: Problem) -> list[Panel]:
    from electrical_engineer.engines.solvers.machines import SPECS

    out = _solve(SPECS, "induction_torque_slip", p)
    points = curve(lambda s: _solve(SPECS, "induction_torque_slip", p | {"slip": s})["torque_Nm"], 0.002, 1, 300)
    marks = [_mark(out["s_tmax"], "highest"), _mark(float(p["slip"]), "here")]
    return [plot("Torque against slip", ("Slip", ""), ("Torque", "N·m"), ("", points), markers=marks)]


def phasors(p: Problem) -> list[Panel]:
    from electrical_engineer.engines.solvers.machines import SPECS

    out = _solve(SPECS, "synchronous_regulation", p)
    v, xs = float(p["v_phase"]), float(p["xs"])
    current = cmath.rect(float(p["i_a"]), {"lag": -1, "lead": 1}.get(str(p["pf_type"]), 0) * math.acos(float(p["pf"])))
    end, ra = complex(out["e_re_V"], out["e_im_V"]), v + current * (number(p, "ra") or 0.0)

    def arrow(a: complex, b: complex) -> Points:
        return [[a.real, a.imag], [b.real, b.imag]]

    series = [("V", arrow(0, v)), ("E", arrow(0, end)), ("I·Xs", arrow(ra, end), {"style": "muted-dashed"})]
    if xs and abs(current):
        series.append(("I", arrow(0, current / abs(current) * 0.4 * v), {"style": "positive"}))
    return [plot("Phasors, with the direction of the current", ("In line with V", "V"), ("At right angles", "V"), *series, equal=True)]


# --- power systems ------------------------------------------------------------------------------------


def _idmt(p: Problem, prefix: str, tms: float, top: float) -> Points:
    pickup = (number(p, f"{prefix}ct_primary_a") or 1.0) * (number(p, f"{prefix}plug_setting") or 1.0)
    kind = str(p.get(f"{prefix}curve") or "standard")
    return curve(lambda i: _power._idmt_time(i / pickup, tms, kind), 1.3 * pickup, max(top, 20 * pickup), 200, log=True)


def _relay_plot(p: Problem, *series: tuple[str, Points]) -> list[Panel]:
    fault = number(p, "i_fault_a") or 0.0
    return [plot("Operating time against current", ("Current", "A"), ("Time", "s"), *series, log="xy", markers=[_mark(fault, "fault")] if fault else None)]


def idmt(p: Problem) -> list[Panel]:
    tms = number(p, "tms")
    if not tms or not number(p, "ct_primary_a"):
        return []
    return _relay_plot(p, ("relay", _idmt(p, "", tms, 2 * (number(p, "i_fault_a") or 0))))


def coordination(p: Problem) -> list[Panel]:
    out = _solve(_power.SPECS, "idmt_coordination", p)
    top = 2 * float(p["i_fault_a"])
    return _relay_plot(p, ("nearer", _idmt(p, "r1_", float(p["r1_tms"]), top)), ("upstream", _idmt(p, "r2_", out["r2_tms"], top)))


def differential(p: Problem) -> list[Panel]:
    out = _solve(_power.SPECS, "differential_bias", p)
    k0 = 0.2 if number(p, "k0_a") is None else number(p, "k0_a")
    slope = 0.3 if number(p, "slope") is None else number(p, "slope")
    line = curve(lambda r: k0 + slope * r, 0, max(2 * out["restraint_A"], 1.0), 50)
    here = [[out["restraint_A"], out["i_operate_A"]]]
    return [plot("The relay trips above the line", ("Restraining current", "A"), ("Difference", "A"), ("trip line", line), ("here", here, {"dots": True}))]


def mho(p: Problem) -> list[Panel]:
    out = _solve(_power.SPECS, "mho_reach", p)
    ratio = float(p["ct_ratio"]) / float(p["vt_ratio"])
    centre = cmath.rect(out["diameter_ohm"] / 2, math.radians(out["mta_deg"]))
    ring = [centre + cmath.rect(abs(centre), 2 * math.pi * n / 180) for n in range(181)]
    end = cmath.rect(float(p["z_line_ohm"]) * ratio, math.radians(float(p["line_angle_deg"])))
    series: list[tuple[Any, ...]] = [("reach", [[z.real, z.imag] for z in ring]), ("line", [[0, 0], [end.real, end.imag]])]
    if number(p, "zf_mag_ohm"):
        angle = number(p, "zf_angle_deg")
        fault = cmath.rect(float(p["zf_mag_ohm"]) * ratio, math.radians(float(p["line_angle_deg"]) if angle is None else angle))
        series.append(("fault", [[fault.real, fault.imag]], {"dots": True}))
    return [plot("The relay trips inside its reach", ("Resistance", "Ω"), ("Reactance", "Ω"), *series, equal=True)]


def restriking(p: Problem) -> list[Panel]:
    out = _solve(_power.SPECS, "cb_rrrv", p)
    peak, omega = out["peak_restrike_V"] / 2e3, out["omega_n_rad_s"]
    points = curve(lambda us: peak * (1 - math.cos(omega * us * 1e-6)), 0, 3e6 * math.pi / omega, 400)
    return [plot("Voltage across the breaker, without losses", ("Time", "µs"), ("v", "kV"), ("v", points), markers=[_mark(1e6 * out["t_peak_s"], "peak")])]


def power_angle(p: Problem) -> list[Panel]:
    """Power against rotor angle before, during and after the fault, with the critical angle."""
    from electrical_engineer.engines.smib_swing import equal_area_angle

    pm, pre, fault, post = (number(p, k) for k in ("pm_pu", "pmax_pre_pu", "pmax_fault_pu", "pmax_post_pu"))
    if not pm or not pre or not post or pm > min(pre, post):
        return []
    fault = fault or 0.0
    start, last = math.asin(pm / pre), math.pi - math.asin(pm / post)
    marks = [_mark(math.degrees(start), "start")]
    try:
        marks.append(_mark(math.degrees(equal_area_angle(pm, start, last, fault, post)), "critical"))
    except ValueError:
        pass
    series = [(name, curve(lambda d, top=top: top * math.sin(math.radians(d)), 0, 180, 181)) for name, top in (("before", pre), ("during", fault), ("after", post))]
    return [plot("Power against rotor angle", ("Rotor angle", "deg"), ("Power", "pu"), *series, markers=marks, hlines=[{"y": pm, "label": "Pm"}])]


def dispatch(p: Problem) -> list[Panel]:
    from electrical_engineer.engines.ed_lambda import EdCase, incremental_cost, solve_lambda_ed

    demand = number(p, "PD", "pd_mw")
    cols = [p.get(k) for k in ("b", "c", "pmin", "pmax")]
    if demand is None or not all(isinstance(c, list) for c in cols):
        return []
    case = EdCase.from_coeff_lists(p.get("a") or [0.0] * len(cols[0]), *cols)
    out = solve_lambda_ed(case, demand)
    series = [(f"unit {n + 1}", [[x, incremental_cost(x, u)] for x in (u.pmin, u.pmax)]) for n, u in enumerate(case.units)]
    here = [[x, incremental_cost(x, u)] for x, u in zip(out["P"], case.units, strict=True)]
    return [
        plot(
            "Cost of one more megawatt from each unit",
            ("Output", "MW"),
            ("Incremental cost", "per MWh"),
            *series,
            ("chosen", here, {"dots": True, "style": "primary"}),
            hlines=[{"y": out["lam"], "label": "λ"}],
        )
    ]
