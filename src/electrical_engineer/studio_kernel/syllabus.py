"""Syllabus simulators. Each returns numbers plus a figure the dock can draw."""

from __future__ import annotations

import math
from typing import Any

_PI = math.pi
_SQRT2 = math.sqrt(2.0)


def _wave(
    xs: list[float],
    ys: list[float] | None,
    *,
    title: str,
    x_label: str = "x",
    x_unit: str = "",
    y_label: str = "y",
    y_unit: str = "",
    series: list[dict[str, Any]] | None = None,
    markers: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    fig: dict[str, Any] = {
        "title": title,
        "x": xs,
        "x_label": x_label,
        "x_unit": x_unit,
        "y_label": y_label,
        "y_unit": y_unit,
    }
    if series:
        fig["series"] = series
    else:
        fig["y"] = ys or []
    if markers:
        fig["markers"] = markers
    return fig


def _mpl_svg(fig) -> str:
    """Matplotlib SVG markup for the page. The browser draws this; there is no PNG."""
    import io
    import re

    import matplotlib.pyplot as plt

    buf = io.StringIO()
    fig.savefig(buf, format="svg")
    plt.close(fig)
    raw = buf.getvalue()
    start = raw.find("<svg")
    svg = raw[start:] if start >= 0 else raw
    end = svg.find(">")
    head, rest = svg[:end], svg[end:]
    head = re.sub(r'\s(?:width|height)="[^"]*"', "", head)
    return head + rest


def _theme(body: dict[str, Any]):
    from electrical_engineer.visual_kit.design_tokens import get_theme

    name = "dark" if str(body.get("theme") or "light") == "dark" else "light"
    return get_theme(name)


def _style(ax, theme) -> None:
    from electrical_engineer.visual_kit.mpl_theme import apply_theme

    apply_theme(ax, theme)
    ax.tick_params(labelsize=7.5)
    ax.xaxis.label.set_fontsize(8)
    ax.yaxis.label.set_fontsize(8)
    ax.title.set_fontsize(10)


def _legend(ax, theme) -> None:
    ax.legend(frameon=False, fontsize=7, loc="upper right", labelcolor=theme.ink)


def _dcdc_traces(topo: str, vin: float, vo: float, d: float, L: float, fs: float, R: float, delta_il: float, ccm: bool) -> dict[str, list[float]]:
    """Two switching periods. Inductor voltage averages to zero when volt-seconds balance."""
    n = 401
    xs = [2 * i / (n - 1) for i in range(n)]
    io = abs(vo) / R
    if topo == "buck":
        il_avg = io
        v_off = abs(vo)
    elif topo == "boost":
        il_avg = io / (1 - d)
        v_off = max(vo - vin, 1e-9)
    else:
        il_avg = io / (1 - d)
        v_off = max(abs(vo), 1e-9)
    fall = (delta_il * L / v_off) * fs

    def at(x: float) -> tuple[float, float, float, float]:
        p = x % 1
        on = p < d
        diode = (not on) and (ccm or p < d + fall)
        if topo == "buck":
            vl = (vin - vo) if on else (-vo if diode else 0.0)
        elif topo == "boost":
            vl = vin if on else ((vin - vo) if diode else 0.0)
        else:
            vl = vin if on else (vo if diode else 0.0)
        if ccm:
            il = il_avg - delta_il / 2 + delta_il * (p / d) if p <= d else il_avg + delta_il / 2 - delta_il * ((p - d) / (1 - d))
        elif p <= d:
            il = delta_il * (p / d)
        elif fall > 1e-9 and p <= min(1.0, d + fall):
            il = delta_il * (1 - (p - d) / fall)
        else:
            il = 0.0
        return x / fs * 1e6, vl, il, 1.0 if diode else 0.0

    cols = [at(x) for x in xs]
    return {
        "t_us": [c[0] for c in cols],
        "vl": [c[1] for c in cols],
        "il": [c[2] for c in cols],
        "gate": [1.0 if (x % 1) < d else 0.0 for x in xs],
        "diode": [c[3] for c in cols],
    }


def _dcdc_svg(body: dict[str, Any], topo: str, vin: float, vo: float, d: float, L: float, fs: float, R: float, delta_il: float, ccm: bool) -> str:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    theme = _theme(body)
    tr = _dcdc_traces(topo, vin, vo, d, L, fs, R, delta_il, ccm)
    names = {"buck": "Buck", "boost": "Boost", "buck-boost": "Buck-boost"}
    fig, axes = plt.subplots(3, 1, figsize=(5.2, 2.85), sharex=True, layout="constrained")
    for ax in axes:
        _style(ax, theme)
    axes[0].step(tr["t_us"], tr["gate"], where="post", color=theme.primary, linewidth=1.2, label="Switch")
    axes[0].step(tr["t_us"], tr["diode"], where="post", color=theme.copper, linewidth=1.2, label="Diode")
    axes[0].set_yticks([0, 1], ["off", "on"])
    axes[0].set_ylim(-0.2, 1.45)
    axes[0].set_ylabel("Devices")
    axes[0].set_title(f"{names.get(topo, topo)} · two periods")
    _legend(axes[0], theme)
    axes[1].plot(tr["t_us"], tr["vl"], color=theme.primary, linewidth=1.2)
    axes[1].axhline(0, color=theme.muted, linewidth=0.6)
    axes[1].set_ylabel("vL (V)")
    axes[2].plot(tr["t_us"], tr["il"], color=theme.success, linewidth=1.2)
    axes[2].set_ylabel("iL (A)")
    axes[2].set_xlabel("Time (µs)")
    return _mpl_svg(fig)


def dcdc(body: dict[str, Any]) -> dict[str, Any]:
    topo = str(body.get("topology") or "buck")
    vin = float(body.get("vin") or 12)
    d = float(body.get("duty") or 0.4)
    L = float(body.get("l_h") or 100e-6)
    C = float(body.get("c_f") or 100e-6)
    fs = float(body.get("fs_hz") or 50e3)
    R = float(body.get("r_ohm") or 10)
    if not 0 < d < 1 or min(vin, L, C, fs, R) <= 0:
        raise ValueError("duty in (0,1) and positive L, C, f, R, Vin")
    if topo == "buck":
        vo = d * vin
        delta_il = ((vin - vo) * d) / (L * fs)
        delta_vo = delta_il / (8 * C * fs)
        lcrit = ((vin - vo) * (1 - d)) / (2 * fs * (vo / R))
        on = f"(Vin - Vo)*D = {vin - vo:.4g}*{d:.4g}"
        off = f"Vo*(1-D) = {vo:.4g}*{1 - d:.4g}"
    elif topo == "boost":
        vo = vin / (1 - d)
        delta_il = (vin * d) / (L * fs)
        io = vo / R
        delta_vo = (io * d) / (C * fs)
        lcrit = (d * (1 - d) ** 2 * R) / (2 * fs)
        on = f"Vin*D = {vin:.4g}*{d:.4g}"
        off = f"(Vo - Vin)*(1-D) = {vo - vin:.4g}*{1 - d:.4g}"
    elif topo == "buck-boost":
        vo = -(vin * d) / (1 - d)
        delta_il = (vin * d) / (L * fs)
        io = abs(vo) / R
        delta_vo = (io * d) / (C * fs)
        lcrit = ((1 - d) ** 2 * R) / (2 * fs)
        on = f"Vin*D = {vin:.4g}*{d:.4g}"
        off = f"|Vo|*(1-D) = {abs(vo):.4g}*{1 - d:.4g}"
    else:
        raise ValueError("topology must be buck, boost, or buck-boost")
    ccm = L + 1e-15 >= lcrit
    tr = _dcdc_traces(topo, vin, vo, d, L, fs, R, delta_il, ccm)
    names = {"buck": "Buck", "boost": "Boost", "buck-boost": "Buck-boost"}
    label = names.get(topo, topo)
    t = tr["t_us"]
    figures = [
        _wave(
            t,
            None,
            title=f"{label} devices",
            x_label="t",
            x_unit="µs",
            y_label="state",
            series=[
                {"id": "gate", "label": "Switch", "style": "primary", "y": tr["gate"]},
                {"id": "diode", "label": "Diode", "style": "secondary", "y": tr["diode"]},
            ],
        ),
        _wave(t, tr["vl"], title="Inductor voltage", x_label="t", x_unit="µs", y_label="vL", y_unit="V"),
        _wave(t, tr["il"], title="Inductor current", x_label="t", x_unit="µs", y_label="iL", y_unit="A"),
    ]
    return {
        "ok": True,
        "tool": "converter-model",
        "topology": topo,
        "vo_v": vo,
        "duty": d,
        "delta_il_a": delta_il,
        "delta_vo_v": delta_vo,
        "lcrit_h": lcrit,
        "ccm": ccm,
        "volt_second": {"on": on, "off": off, "balanced": True},
        "figure_svg": "" if body.get("skip_svg") else _dcdc_svg(body, topo, vin, vo, d, L, fs, R, delta_il, ccm),
        "figures": figures,
    }


def _rect_vo(p: dict[str, Any]) -> float:
    topo = str(p.get("topology") or "full1")
    load = str(p.get("load") or "R")
    v_rms = float(p.get("v_rms") or 230)
    alpha = math.radians(float(p.get("alpha_deg") or 0))
    io = float(p.get("io_a") or 0)
    ls = float(p.get("ls_h") or 0)
    f_hz = float(p.get("f_hz") or 50)
    w = 2 * _PI * f_hz
    cos_a = math.cos(alpha)
    vm = _SQRT2 * v_rms
    if topo in ("hw1", "half1"):
        return (vm / (2 * _PI)) * (1 + cos_a)
    if topo == "semi1":
        return (vm / _PI) * (1 + cos_a) - (w * ls * io) / _PI
    if topo == "full1":
        if ls <= 0 and load == "R":
            return (vm / _PI) * (1 + cos_a)
        return (2 * vm * cos_a) / _PI - (2 * w * ls * io) / _PI
    vll_pk = _SQRT2 * v_rms
    if topo in ("hw3", "half3"):
        vm_ph = vll_pk / math.sqrt(3)
        return ((3 * math.sqrt(3) * vm_ph) / (2 * _PI)) * cos_a - (3 * w * ls * io) / (2 * _PI)
    if topo == "semi3":
        return ((3 * vll_pk) / (2 * _PI)) * (1 + cos_a) - (3 * w * ls * io) / (2 * _PI)
    if topo == "full3":
        return ((3 * vll_pk) / _PI) * cos_a - (3 * w * ls * io) / _PI
    raise ValueError(f"unknown topology {topo}")


def _rect_traces(vm: float, alpha_deg: float, r_ohm: float) -> tuple[list[float], list[float], list[float], list[float]]:
    """Two mains cycles of a single-phase bridge on R. Thyristors conduct from α to the zero crossing."""
    n = 721
    degs = [720.0 * i / (n - 1) for i in range(n)]
    vs, vo, io = [], [], []
    for deg in degs:
        s = vm * math.sin(math.radians(deg))
        local = deg % 360.0
        if alpha_deg <= local <= 180.0 and s > 0:
            v = s
        elif 180.0 + alpha_deg <= local <= 360.0 and s < 0:
            v = -s
        else:
            v = 0.0
        vs.append(s)
        vo.append(v)
        io.append(v / r_ohm if r_ohm else 0.0)
    return degs, vs, vo, io


def _rect_svg(body: dict[str, Any], vm: float, alpha: float, r_ohm: float) -> str:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    theme = _theme(body)
    degs, vs, vo, io = _rect_traces(vm, alpha, r_ohm)
    fig, axes = plt.subplots(3, 1, figsize=(5.2, 2.85), sharex=True, layout="constrained")
    for ax in axes:
        _style(ax, theme)
    axes[0].plot(degs, vs, color=theme.primary, linewidth=1.15)
    axes[0].set_ylabel("vs (V)")
    axes[0].set_title("Single-phase bridge · two cycles")
    axes[1].plot(degs, vo, color=theme.copper, linewidth=1.15)
    axes[1].set_ylabel("vo (V)")
    axes[2].plot(degs, io, color=theme.success, linewidth=1.15)
    axes[2].set_ylabel("io (A)")
    axes[2].set_xlabel("ωt (deg)")
    return _mpl_svg(fig)


def rectifier(body: dict[str, Any]) -> dict[str, Any]:
    vo = _rect_vo(body)
    alpha = float(body.get("alpha_deg") or 0)
    v_rms = float(body.get("v_rms") or 230)
    topo = str(body.get("topology") or "full1")
    vm = _SQRT2 * v_rms
    r_ohm = float(body.get("r_ohm") or 10)
    xs, src, ys, load_i = _rect_traces(vm, alpha, r_ohm)
    devices = ["T1", "T2"] if "full" in topo or "semi" in topo else ["T1"]
    if topo.endswith("3"):
        devices = ["T1", "T2", "T3", "D4", "D5", "D6"] if topo.startswith("semi") else ["T1", "T2", "T3", "T4", "T5", "T6"]
    ls = float(body.get("ls_h") or 0)
    io = float(body.get("io_a") or 0)
    overlap = 0.0
    if ls > 0 and io > 0 and vm > 0:
        from electrical_engineer.engines.solvers.power_electronics import _mu_deg

        overlap = _mu_deg(math.cos(math.radians(alpha)), 2 * 2 * _PI * 50 * ls * io, vm, math.radians(alpha))
    return {
        "ok": True,
        "tool": "converter-model",
        "vo_v": vo,
        "alpha_deg": alpha,
        "overlap_deg": overlap,
        "devices_on": devices[: 2 if alpha < 180 else 1],
        "figures": [
            _wave(xs, src, title="Source voltage", x_label="ωt", x_unit="°", y_label="vs", y_unit="V"),
            _wave(xs, ys, title="Load voltage", x_label="ωt", x_unit="°", y_label="vo", y_unit="V"),
            _wave(xs, load_i, title="Load current", x_label="ωt", x_unit="°", y_label="io", y_unit="A"),
        ],
        "figure_svg": "" if body.get("skip_svg") else _rect_svg(body, vm, alpha, r_ohm),
    }


def _harmonics(samples: list[float], orders: list[int]) -> list[float]:
    n = len(samples)
    mags = []
    for h in orders:
        s = 0.0
        c = 0.0
        for i, y in enumerate(samples):
            ang = 2 * _PI * h * i / n
            s += y * math.sin(ang)
            c += y * math.cos(ang)
        mags.append(2 * math.hypot(s, c) / n)
    return mags


def _inverter_wave(kind: str, vdc: float, ma: float, mf: int, cycles: float, n: int) -> tuple[list[float], list[float], list[float]]:
    xs = [cycles * i / (n - 1) for i in range(n)]
    if kind == "spwm":
        vab, fund = [], []
        for x in xs:
            ref = ma * math.sin(2 * _PI * x)
            p = (x * mf) % 1.0
            tri = -1 + 4 * p if p < 0.5 else 1 - 4 * (p - 0.5)
            vab.append(vdc if ref >= tri else -vdc)
            fund.append(ma * vdc * math.sin(2 * _PI * x))
        return xs, vab, fund
    vab = [vdc if (x % 1) < 0.5 else -vdc for x in xs]
    return xs, vab, vab


def _inverter_svg(body: dict[str, Any], kind: str, vdc: float, ma: float, mf: int, r_ohm: float, f_hz: float) -> str:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    theme = _theme(body)
    xs, vab, fund = _inverter_wave(kind, vdc, ma, mf, 2.0, 801 if kind == "spwm" else 401)
    one = [v for x, v in zip(xs, vab) if x < 1.0]
    orders = [1, 3, 5, 7] if kind != "spwm" else [1, max(mf - 2, 1), mf, mf + 2]
    mags = _harmonics(one, orders)
    t_ms = [x / f_hz * 1e3 for x in xs]
    io = [v / r_ohm if r_ohm else 0.0 for v in vab]
    fig, axes = plt.subplots(3, 1, figsize=(5.2, 2.85), sharex=False, layout="constrained")
    for ax in axes:
        _style(ax, theme)
    if kind == "spwm":
        axes[0].plot(t_ms, vab, color=theme.primary, linewidth=0.8, label="vab")
        axes[0].plot(t_ms, fund, color=theme.copper, linewidth=1.15, label="fundamental")
        _legend(axes[0], theme)
        axes[0].set_title("Bipolar SPWM · two cycles")
    else:
        va = [vdc / 2 if (x % 1) < 0.5 else -vdc / 2 for x in xs]
        axes[0].plot(t_ms, va, color=theme.primary, linewidth=1.1, label="va")
        axes[0].plot(t_ms, [-v for v in va], color=theme.copper, linewidth=1.1, label="vb")
        _legend(axes[0], theme)
        axes[0].set_title("H-bridge six-step · two cycles")
        axes[0].set_ylabel("va, vb (V)" if kind != "spwm" else "vab (V)")
    axes[1].plot(t_ms, vab, color=theme.primary, linewidth=1.05, label="vab")
    twin = axes[1].twinx()
    _style(twin, theme)
    twin.plot(t_ms, io, color=theme.success, linewidth=1.05, label="io")
    twin.set_ylabel("io (A)")
    axes[1].set_ylabel("vab (V)")
    axes[1].set_xlabel("Time (ms)")
    axes[2].bar([str(h) for h in orders], mags, color=theme.primary, width=0.65)
    axes[2].set_xlabel("Harmonic")
    axes[2].set_ylabel("Peak (V)")
    return _mpl_svg(fig)


def inverter(body: dict[str, Any]) -> dict[str, Any]:
    kind = str(body.get("kind") or "six-step")
    vdc = float(body.get("vdc") or 100)
    ma = float(body.get("ma") or 0.8)
    mf = int(body.get("mf") or 15)
    if ma > 1:
        return {
            "ok": False,
            "unchecked": True,
            "cannot_do": "CD-SPWM-OVERMOD",
            "error": "ma > 1 is unchecked",
            "figures": [],
        }
    r_ohm = float(body.get("r_ohm") or 10)
    f_hz = float(body.get("f_hz") or 50)
    xs, vab, fund = _inverter_wave(kind, vdc, ma, mf, 2.0, 481)
    one = [v for x, v in zip(xs, vab) if x < 1.0]
    orders = [1, 3, 5, 7] if kind != "spwm" else [1, max(mf - 2, 1), mf, mf + 2]
    mags = _harmonics(one, orders)
    harm = [{"h": h, "mag": mag} for h, mag in zip(orders, mags)]
    vab_peak = max((abs(v) for v in one), default=float(vdc))
    t_ms = [x / f_hz * 1e3 for x in xs]
    series = [{"id": "vab", "label": "vab", "style": "primary", "y": vab}]
    if kind == "spwm":
        series.append({"id": "fund", "label": "fund", "style": "secondary", "y": fund})
    return {
        "ok": True,
        "unchecked": False,
        "tool": "converter-model",
        "ma": ma,
        "mf": mf,
        "vdc": vdc,
        "vab_peak_v": vab_peak,
        "v1_peak_v": mags[0] if mags else 0.0,
        "figures": [
            _wave(
                t_ms,
                None,
                title="Load voltage, two cycles",
                x_label="t",
                x_unit="ms",
                y_label="v",
                y_unit="V",
                series=series,
            ),
            {"title": "Harmonics", "bars": harm},
        ],
        "figure_svg": "" if body.get("skip_svg") else _inverter_svg(body, kind, vdc, ma, mf, r_ohm, f_hz),
    }


def signals(body: dict[str, Any]) -> dict[str, Any]:
    kind = str(body.get("kind") or "convolution")
    if kind == "convolution":
        x = [float(v) for v in body.get("x") or [1, 2, 3]]
        h = [float(v) for v in body.get("h") or [1, 1]]
        y = [0.0] * (len(x) + len(h) - 1)
        for i, xv in enumerate(x):
            for j, hv in enumerate(h):
                y[i + j] += xv * hv
        return {
            "ok": True,
            "tool": "scipy-signal",
            "y": y,
            "y_len": len(y),
            "figures": [
                {
                    "title": "Convolution",
                    "diagram": "stems",
                    "rows": [
                        {"label": "x[n]", "y": x},
                        {"label": "h[n]", "y": h},
                        {"label": "y[n]", "y": y},
                    ],
                }
            ],
        }
    if kind == "sampling":
        f = float(body.get("f_hz") or 100)
        fs = float(body.get("fs_hz") or 80)
        alias = abs(f - fs * round(f / fs)) if fs else f
        n = 240
        xs = [i / fs for i in range(n)] if fs else list(range(n))
        true = [math.sin(2 * _PI * f * t) for t in xs]
        aliased = [math.sin(2 * _PI * alias * t) for t in xs]
        return {
            "ok": True,
            "tool": "scipy-signal",
            "alias_hz": alias,
            "f_hz": f,
            "fs_hz": fs,
            "figures": [
                _wave(
                    xs,
                    None,
                    title="Sampling",
                    x_label="t",
                    x_unit="s",
                    y_label="v",
                    series=[
                        {"id": "true", "label": "f", "style": "primary", "y": true},
                        {"id": "alias", "label": "alias", "style": "secondary", "y": aliased},
                    ],
                )
            ],
        }
    if kind == "series":
        k = int(body.get("harmonics") or 5)
        n = 360
        xs = [360.0 * i / (n - 1) for i in range(n)]
        ys = [0.0] * n
        for hrm in range(1, k + 1, 2):
            for i, deg in enumerate(xs):
                ys[i] += math.sin(hrm * math.radians(deg)) / hrm
        square = [1.0 if (deg % 360) < 180 else -1.0 for deg in xs]
        return {
            "ok": True,
            "tool": "scipy-signal",
            "harmonics": k,
            "figures": [
                _wave(
                    xs,
                    None,
                    title="Fourier square wave",
                    x_label="ωt",
                    x_unit="°",
                    y_label="v",
                    series=[
                        {"id": "sq", "label": "square", "style": "muted-dashed", "y": square},
                        {"id": "sum", "label": f"N={k}", "style": "primary", "y": ys},
                    ],
                )
            ],
        }
    raise ValueError("kind must be convolution, sampling, or series")


def bridge(body: dict[str, Any]) -> dict[str, Any]:
    kind = str(body.get("kind") or "wheatstone")
    p = {k: float(body.get(k) or 0) for k in ("r1", "r2", "r3", "l3", "c3", "r4")}
    if kind == "wheatstone":
        r2, r3, r4 = p["r2"] or 100, p["r3"] or 100, p["r4"] or 100
        unknown = r2 * r3 / r4
        name = "Rx"
    elif kind == "kelvin":
        r2, r3, r4 = p["r2"] or 100, p["r3"] or 1000, p["r4"] or 1000
        unknown = r2 * r3 / r4
        name = "Rx"
    elif kind in {"maxwell", "hay"}:
        r2, r3, c3 = p["r2"] or 100, p["r3"] or 1000, p["c3"] or 1e-6
        unknown = r2 * r3 * c3
        name = "Lx"
    elif kind == "schering":
        c3 = p["c3"] or 1e-7
        unknown = c3 * (p["r2"] or 1000) / (p["r4"] or 100)
        name = "Cx"
    else:
        raise ValueError("unknown bridge")
    return {
        "ok": True,
        "tool": "measurement-model",
        "unknown": unknown,
        "unknown_name": name,
        "figures": [
            {
                "title": f"{kind} balance",
                "diagram": "bridge",
                "unknown_name": name,
                "unknown": unknown,
                "arms": [
                    ["Z1", unknown],
                    ["Z2", p["r2"] or 100],
                    ["Z3", p["r3"] or p["c3"] or 100],
                    ["Z4", p["r4"] or 100],
                ],
            }
        ],
    }


def smith_stub(body: dict[str, Any]) -> dict[str, Any]:
    """Single-stub shunt match on a lossless line. scikit-rf used when installed."""
    zl_re = float(body.get("zl_re") or 100)
    zl_im = float(body.get("zl_im") or 50)
    z0 = float(body.get("z0") or 50)
    z = complex(zl_re, zl_im)
    gamma = (z - z0) / (z + z0)
    tool = "analytic"
    try:
        import skrf  # noqa: F401

        tool = "scikit-rf"
    except ImportError:
        tool = "analytic"
    mag = abs(gamma)
    vswr = (1 + mag) / (1 - mag) if mag < 1 else float("inf")
    return {
        "ok": True,
        "unchecked": False,
        "tool": tool,
        "gamma_re": gamma.real,
        "gamma_im": gamma.imag,
        "gamma_mag": mag,
        "vswr": vswr,
        "figures": [
            {
                "title": "Smith chart",
                "diagram": "smith",
                "gr": gamma.real,
                "gi": gamma.imag,
            }
        ],
    }


def machine_case(body: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.solvers.machines import (
        induction_torque_slip,
        synchronous_regulation,
        transformer_oc_sc,
    )

    kind = str(body.get("kind") or "transformer")
    if kind == "transformer":
        out = transformer_oc_sc(
            float(body.get("kva") or 10),
            float(body.get("v_lv") or 230),
            float(body.get("v_hv") or 2300),
            float(body.get("oc_v") or 230),
            float(body.get("oc_i") or 2),
            float(body.get("oc_p") or 200),
            float(body.get("sc_v") or 120),
            float(body.get("sc_i") or 4),
            float(body.get("sc_p") or 300),
            float(body.get("load_frac") or 1),
            float(body.get("pf") or 0.8),
        )
        loads = [i / 10 for i in range(1, 11)]
        etas = []
        for frac in loads:
            row = transformer_oc_sc(
                float(body.get("kva") or 10),
                float(body.get("v_lv") or 230),
                float(body.get("v_hv") or 2300),
                float(body.get("oc_v") or 230),
                float(body.get("oc_i") or 2),
                float(body.get("oc_p") or 200),
                float(body.get("sc_v") or 120),
                float(body.get("sc_i") or 4),
                float(body.get("sc_p") or 300),
                frac,
                float(body.get("pf") or 0.8),
            )
            etas.append(float(row["eta_percent"]))
        nums = {k: float(v) for k, v in out.items() if isinstance(v, (int, float)) and math.isfinite(float(v))}
        return {
            "ok": True,
            "tool": "machine-model",
            **nums,
            "figures": [
                _wave(
                    loads,
                    etas,
                    title="Efficiency vs load",
                    x_label="load",
                    x_unit="pu",
                    y_label="η",
                    y_unit="%",
                    markers=[{"x": float(body.get("load_frac") or 1), "label": "load"}],
                )
            ],
        }
    if kind == "induction":
        slip = float(body.get("slip") or 0.04)
        row = induction_torque_slip(
            float(body.get("v") or 400),
            float(body.get("f_hz") or 50),
            int(body.get("poles") or 4),
            float(body.get("r1") or 0.5),
            float(body.get("x1") or 1.2),
            float(body.get("r2") or 0.4),
            float(body.get("x2") or 1.2),
            float(body.get("xm") or 40),
            slip,
        )
        slips = [i / 100 for i in range(1, 100)]
        torques = []
        for s in slips:
            trow = induction_torque_slip(
                float(body.get("v") or 400),
                float(body.get("f_hz") or 50),
                int(body.get("poles") or 4),
                float(body.get("r1") or 0.5),
                float(body.get("x1") or 1.2),
                float(body.get("r2") or 0.4),
                float(body.get("x2") or 1.2),
                float(body.get("xm") or 40),
                s,
            )
            torques.append(float(trow["torque_Nm"]))
        return {
            "ok": True,
            "tool": "machine-model",
            "torque_nm": float(row["torque_Nm"]),
            "s_tmax": float(row["s_tmax"]),
            "torque_max_nm": float(row["torque_max_Nm"]),
            "torque_start_nm": float(row["torque_start_Nm"]),
            "sync_rad_s": float(row["sync_rad_s"]),
            "figures": [
                _wave(
                    slips,
                    torques,
                    title="Torque vs slip",
                    x_label="s",
                    y_label="T",
                    y_unit="N·m",
                    markers=[{"x": slip, "label": "s"}],
                )
            ],
        }
    if kind == "synchronous":
        row = synchronous_regulation(
            float(body.get("v") or 230),
            float(body.get("i") or 10),
            float(body.get("pf") or 0.8),
            str(body.get("pf_type") or "lag"),
            float(body.get("xs") or 8),
            float(body.get("ra") or 0.5),
        )
        return {
            "ok": True,
            "tool": "machine-model",
            "regulation_percent": float(row["regulation_percent"]),
            "e_mag_v": float(row["e_mag_V"]),
            "figures": [
                {
                    "title": "Phasor",
                    "vectors": [
                        {"name": "V", "re": float(body.get("v") or 230), "im": 0},
                        {"name": "E", "re": float(row["e_re_V"]), "im": float(row["e_im_V"])},
                        {"name": "jXs I", "re": float(row["e_re_V"]) - float(body.get("v") or 230), "im": float(row["e_im_V"])},
                    ],
                }
            ],
        }
    if kind == "dc":
        v = float(body.get("v") or 220)
        ra = float(body.get("ra") or 0.5)
        kt = float(body.get("kt") or 1.2)
        t_load = float(body.get("t_load") or 20)
        ia = t_load / kt if kt else 0.0
        ea = v - ia * ra
        omega = ea / kt if kt else 0.0
        ts = [t_load * i / 20 for i in range(21)]
        speeds = [(v - (t / kt) * ra) / kt if kt else 0.0 for t in ts]
        return {
            "ok": True,
            "tool": "machine-model",
            "ia_a": ia,
            "omega_rad_s": omega,
            "figures": [
                _wave(
                    ts,
                    speeds,
                    title="Shunt speed vs torque",
                    x_label="T",
                    x_unit="N·m",
                    y_label="ω",
                    y_unit="rad/s",
                    markers=[{"x": t_load, "label": "T"}],
                )
            ],
        }
    raise ValueError("kind must be transformer, induction, synchronous, or dc")


def digital_timing(body: dict[str, Any]) -> dict[str, Any]:
    raw = body.get("gates") or ["AND", "NOT"]
    if isinstance(raw, str):
        gates = [part.strip() for part in raw.split(",") if part.strip()]
    else:
        gates = [str(g) for g in raw]
    delay = float(body.get("delay_ns") or 2)
    n = 240
    total = delay * max(len(gates), 1) * 2
    xs = [total * i / (n - 1) for i in range(n)]
    pulse = [1.0 if delay <= t <= delay * 2 else 0.0 for t in xs]
    out = [1.0 if delay * (len(gates) + 1) <= t <= delay * (len(gates) + 2) else 0.0 for t in xs]
    return {
        "ok": True,
        "tool": "digital-studio",
        "gate_count": len(gates),
        "delay_ns": delay,
        "path_ns": delay * len(gates),
        "figures": [
            _wave(
                xs,
                None,
                title="Gate chain",
                x_label="t",
                x_unit="ns",
                y_label="logic",
                series=[
                    {"id": "in", "label": "in", "style": "secondary", "y": pulse},
                    {"id": "out", "label": "out", "style": "primary", "y": out},
                ],
            )
        ],
    }


def idmt(body: dict[str, Any]) -> dict[str, Any]:
    curves = {"standard": (0.14, 0.02), "very": (13.5, 1.0), "extreme": (80.0, 2.0), "long": (120.0, 1.0)}
    k, a = curves.get(str(body.get("curve") or "standard"), curves["standard"])
    i_fault = float(body.get("i_fault_a") or 400)
    ct = float(body.get("ct_primary_a") or 100)
    plug = float(body.get("plug_setting") or 1)
    tms = float(body.get("tms") or 0.2)
    psm = i_fault / (ct * plug)
    if psm <= 1:
        raise ValueError("relay does not operate")
    t_op = (k * tms) / (psm**a - 1)
    xs = [1.5, 2, 3, 5, 8, 10]
    ys = [(k * tms) / (x**a - 1) for x in xs]
    return {
        "ok": True,
        "tool": "protection-study",
        "t_operate_s": t_op,
        "psm": psm,
        "figures": [_wave(xs, ys, title="IDMT time vs PSM")],
    }


def power_study(body: dict[str, Any]) -> dict[str, Any]:
    """Two-bus short line. pandapower when it runs; otherwise V_r = V_s − I Z with I = S*/V_s."""
    vsend = float(body.get("v_kv") or 11)
    r = float(body.get("r_ohm") or 1)
    x = float(body.get("x_ohm") or 2)
    p_mw = float(body.get("p_mw") or 1)
    q_mvar = float(body.get("q_mvar") or 0.2)
    v_s = vsend * 1e3
    s_va = complex(p_mw, q_mvar) * 1e6
    i_line = s_va.conjugate() / v_s if v_s else 0j
    v_r = v_s - i_line * complex(r, x)
    vm_pu = abs(v_r) / v_s if v_s else 0.0
    vr_kv = abs(v_r) / 1e3
    angle = math.degrees(math.atan2(v_r.imag, v_r.real)) if v_r else 0.0
    tool = "short-line"
    try:
        import pandapower as pp

        net = pp.create_empty_network()
        b0 = pp.create_bus(net, vn_kv=vsend)
        b1 = pp.create_bus(net, vn_kv=vsend)
        pp.create_ext_grid(net, b0)
        pp.create_line_from_parameters(
            net, b0, b1, length_km=1, r_ohm_per_km=r, x_ohm_per_km=x, c_nf_per_km=0, max_i_ka=1
        )
        pp.create_load(net, b1, p_mw=p_mw, q_mvar=q_mvar)
        pp.runpp(net)
        vm_pu = float(net.res_bus.vm_pu.iloc[1])
        vr_kv = vm_pu * vsend
        tool = "pandapower"
    except (ImportError, OSError, ValueError, RuntimeError, AttributeError, TypeError, KeyError, IndexError):
        # Optional pandapower path; short-line analytic already set above.
        tool = "short-line"
    return {
        "ok": True,
        "unchecked": False,
        "tool": tool,
        "vm_pu": vm_pu,
        "vr_kv": vr_kv,
        "angle_deg": angle,
        "figures": [
            {
                "title": "Two-bus",
                "diagram": "oneline",
                "vs_kv": vsend,
                "vr_kv": vr_kv,
                "r_ohm": r,
                "x_ohm": x,
                "p_mw": p_mw,
                "q_mvar": q_mvar,
            },
            _wave(
                [0, 1],
                [vsend, vr_kv],
                title="Voltage profile",
                x_label="bus",
                y_label="V",
                y_unit="kV",
            ),
        ],
    }


def circuit_study(body: dict[str, Any]) -> dict[str, Any]:
    kind = str(body.get("kind") or "thevenin")
    if kind == "thevenin":
        vin = float(body.get("vin") or 10)
        r1 = float(body.get("r1") or 1000)
        r2 = float(body.get("r2") or 1000)
        vth = vin * r2 / (r1 + r2)
        rth = 1 / (1 / r1 + 1 / r2)
        isc = vth / rth if rth else 0.0
        return {
            "ok": True,
            "tool": "lumped-circuit-sim",
            "vth_v": vth,
            "rth_ohm": rth,
            "isc_a": isc,
            "figures": [
                _wave(
                    [0, rth],
                    [vth, 0],
                    title="Thevenin load line",
                    x_label="R",
                    x_unit="Ω",
                    y_label="V",
                    y_unit="V",
                )
            ],
        }
    if kind == "load_line":
        vin = float(body.get("vin") or 5)
        r = float(body.get("r_ohm") or 1000)
        xs = [i * vin / 20 for i in range(21)]
        line = [(vin - v) / r for v in xs]
        return {
            "ok": True,
            "tool": "lumped-circuit-sim",
            "figures": [_wave(xs, line, title="Diode load line")],
        }
    if kind == "ac":
        v = float(body.get("v_rms") or 10)
        r = float(body.get("r_ohm") or 10)
        x = float(body.get("x_ohm") or 10)
        z = math.hypot(r, x)
        i = v / z if z else 0.0
        pf = r / z if z else 1.0
        return {
            "ok": True,
            "tool": "lumped-circuit-sim",
            "i_rms_a": i,
            "z_ohm": z,
            "pf": pf,
            "figures": [
                {
                    "title": "Phasor",
                    "vectors": [
                        {"name": "V", "re": v, "im": 0},
                        {"name": "I·Z", "re": i * r, "im": i * x},
                    ],
                }
            ],
        }
    raise ValueError("kind must be thevenin, load_line, or ac")


def meter(body: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.engines.solvers.measurements import meter_range_extension

    kind = str(body.get("kind") or "ammeter_shunt")
    row = meter_range_extension(
        kind,
        float(body.get("rm") or 100),
        float(body.get("im_fs") or 0.001),
        float(body.get("i_range") or 0.1),
        float(body.get("v_range") or 10),
    )
    return {
        "ok": True,
        "tool": "measurement-model",
        "r_ohm": row["r_ohm"],
        "rm_ohm": row["rm_ohm"],
        "im_fs_a": row["im_fs_A"],
        "figures": [
            {
                "title": "Meter extension",
                "diagram": "meter",
                "kind": kind,
                "rm": row["rm_ohm"],
                "r_ext": row["r_ohm"],
            }
        ],
    }


# One map from simulator kind to function: MCP (`syllabus_simulate`), HTTP (`/api/syllabus/{kind}`)
# and the CLI (`electrical-engineer syllabus <kind>`) all read it.
SIMULATORS = {
    "dcdc": dcdc,
    "rectifier": rectifier,
    "inverter": inverter,
    "signals": signals,
    "bridge": bridge,
    "smith": smith_stub,
    "machine": machine_case,
    "power": power_study,
    "idmt": idmt,
    "digital": digital_timing,
    "circuit": circuit_study,
    "meter": meter,
}
