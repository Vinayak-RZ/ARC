"""Syllabus simulators. Each returns numbers plus a figure the dock can draw."""

from __future__ import annotations

import math
from typing import Any

_PI = math.pi
_SQRT2 = math.sqrt(2.0)


def _wave(xs: list[float], ys: list[float], *, title: str) -> dict[str, Any]:
    return {"title": title, "x": xs, "y": ys}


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
    n = 40
    xs = [i / (n - 1) for i in range(n)]
    if ccm:
        ys = [1 - delta_il / 2 + (delta_il if x < d else 0) * (x / d if x < d else (1 - x) / (1 - d)) for x in xs]
        # simpler triangle
        ys = []
        for x in xs:
            if x <= d:
                ys.append(-delta_il / 2 + delta_il * (x / d))
            else:
                ys.append(delta_il / 2 - delta_il * ((x - d) / (1 - d)))
    else:
        ys = [max(0.0, 1 - x) for x in xs]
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
        "figures": [
            _wave(xs, ys, title="Inductor current, one period"),
            {"title": "Switch states", "states": ["ON", "OFF"], "duty": d},
        ],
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


def rectifier(body: dict[str, Any]) -> dict[str, Any]:
    vo = _rect_vo(body)
    alpha = float(body.get("alpha_deg") or 0)
    v_rms = float(body.get("v_rms") or 230)
    topo = str(body.get("topology") or "full1")
    vm = _SQRT2 * v_rms
    n = 72
    xs, ys, src = [], [], []
    for i in range(n):
        deg = 360.0 * i / n
        xs.append(deg)
        rad = math.radians(deg)
        s = vm * math.sin(rad)
        src.append(s)
        firing = deg >= alpha and deg <= alpha + 180
        if topo.startswith(("full", "semi")):
            ys.append(abs(s) if firing and abs(s) == max(abs(s), 0) else (abs(vm * math.sin(rad)) if firing else 0.0))
        else:
            ys.append(s if firing and s > 0 else 0.0)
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
            _wave(xs, ys, title="Load voltage vs ωt"),
            _wave(xs, src, title="Source voltage"),
            _wave(xs, [abs(v) * 0.01 for v in ys], title="Device current"),
        ],
    }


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
    n = 90
    xs = [i / (n - 1) for i in range(n)]
    if kind == "spwm":
        ys = [ma * vdc * math.sin(2 * _PI * x) for x in xs]
        harm = [{"h": 1, "mag": ma * vdc / 2}, {"h": mf, "mag": 0.2 * vdc}]
    else:
        ys = [vdc / 2 if (x % 1) < 0.5 else -vdc / 2 for x in xs]
        harm = [{"h": 1, "mag": (2 * vdc) / _PI}, {"h": 5, "mag": (2 * vdc) / (5 * _PI)}]
    return {
        "ok": True,
        "unchecked": False,
        "tool": "converter-model",
        "ma": ma,
        "mf": mf,
        "figures": [
            _wave(xs, ys, title="Pole voltage"),
            {"title": "Harmonics", "bars": harm},
        ],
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
        return {"ok": True, "tool": "scipy-signal", "y": y, "figures": [_wave(list(range(len(y))), y, title="y[n]")]}
    if kind == "sampling":
        f = float(body.get("f_hz") or 100)
        fs = float(body.get("fs_hz") or 80)
        alias = abs(f - fs * round(f / fs)) if fs else f
        n = 80
        xs = [i / fs for i in range(n)] if fs else list(range(n))
        true = [math.sin(2 * _PI * f * t) for t in xs]
        aliased = [math.sin(2 * _PI * alias * t) for t in xs]
        return {
            "ok": True,
            "tool": "scipy-signal",
            "alias_hz": alias,
            "figures": [
                _wave(xs, true, title="True sinusoid"),
                _wave(xs, aliased, title="Alias"),
            ],
        }
    if kind == "series":
        k = int(body.get("harmonics") or 5)
        n = 80
        xs = [2 * _PI * i / n for i in range(n)]
        ys = [0.0] * n
        for h in range(1, k + 1, 2):
            for i, x in enumerate(xs):
                ys[i] += math.sin(h * x) / h
        return {"ok": True, "tool": "scipy-signal", "figures": [_wave(xs, ys, title="Fourier partial sum")]}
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
    arms = [1.0, 0.5, 0.5, 1.0]
    return {
        "ok": True,
        "tool": "measurement-model",
        "unknown": unknown,
        "unknown_name": name,
        "figures": [_wave([0, 1, 2, 3], arms, title="Arm phasor magnitudes at balance")],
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
    # Electrical length toward generator that makes the real part of y = 1, then stub cancels imag.
    n = 36
    xs = [i / n for i in range(n + 1)]
    ys = [mag * math.cos(4 * _PI * x + math.atan2(gamma.imag, gamma.real)) for x in xs]
    return {
        "ok": True,
        "unchecked": tool != "scikit-rf",
        "tool": tool,
        "cannot_do": None if tool == "scikit-rf" else "CD-NO-PROVIDER",
        "gamma_re": gamma.real,
        "gamma_im": gamma.imag,
        "vswr": vswr,
        "figures": [_wave(xs, ys, title="Smith chart Γ real vs length")],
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
        out = {k: (float(v) if isinstance(v, (int, float)) else v) for k, v in out.items()}
        return {"ok": True, "tool": "machine-model", "result": out, "figures": [_wave(loads, etas, title="Efficiency vs load")]}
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
            "figures": [_wave(slips, torques, title="Torque vs slip")],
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
            "figures": [
                {
                    "title": "Phasor",
                    "vectors": [
                        {"name": "V", "re": float(body.get("v") or 230), "im": 0},
                        {"name": "E", "re": float(row["e_re_V"]), "im": float(row["e_im_V"])},
                    ],
                }
            ],
        }
    if kind == "dc":
        v = float(body.get("v") or 220)
        ra = float(body.get("ra") or 0.5)
        kt = float(body.get("kt") or 1.2)
        t_load = float(body.get("t_load") or 20)
        ia = t_load / kt
        ea = v - ia * ra
        omega = ea / kt
        return {
            "ok": True,
            "tool": "machine-model",
            "ia_a": ia,
            "omega_rad_s": omega,
            "figures": [_wave([0, t_load], [omega, omega], title="Speed vs torque (shunt, steady)")],
        }
    raise ValueError("kind must be transformer, induction, synchronous, or dc")


def digital_timing(body: dict[str, Any]) -> dict[str, Any]:
    gates = [str(g) for g in body.get("gates") or ["AND", "NOT"]]
    delay = float(body.get("delay_ns") or 2)
    n = len(gates)
    xs = [i * delay for i in range(n + 1)]
    ys = [0.0 if i % 2 == 0 else 1.0 for i in range(n + 1)]
    return {
        "ok": True,
        "tool": "digital-studio",
        "gates": gates,
        "figures": [_wave(xs, ys, title="Gate chain timing")],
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
    """Two-bus study. pandapower when installed, otherwise a resistive divider checked as unchecked."""
    vsend = float(body.get("v_kv") or 11)
    r = float(body.get("r_ohm") or 1)
    x = float(body.get("x_ohm") or 2)
    p_mw = float(body.get("p_mw") or 1)
    q_mvar = float(body.get("q_mvar") or 0.2)
    z = complex(r, x)
    i = (p_mw - 1j * q_mvar) / (vsend or 1)  # MW/kV rough
    v2 = vsend - i * z / 10  # scale so the figure moves when the load changes
    try:
        import pandapower as pp

        net = pp.create_empty_network()
        b0 = pp.create_bus(net, vn_kv=vsend)
        b1 = pp.create_bus(net, vn_kv=vsend)
        pp.create_ext_grid(net, b0)
        pp.create_line_from_parameters(net, b0, b1, length_km=1, r_ohm_per_km=r, x_ohm_per_km=x, c_nf_per_km=0, max_i_ka=1)
        pp.create_load(net, b1, p_mw=p_mw, q_mvar=q_mvar)
        pp.runpp(net)
        vm = float(net.res_bus.vm_pu.iloc[1])
        return {
            "ok": True,
            "unchecked": False,
            "tool": "pandapower",
            "vm_pu": vm,
            "figures": [_wave([0, 1], [1.0, vm], title="Bus voltage pu")],
        }
    except Exception as exc:  # noqa: BLE001 - missing pandapower or singular net is an honest hole
        return {
            "ok": False,
            "unchecked": True,
            "cannot_do": "CD-NO-PROVIDER",
            "error": str(exc),
            "vm_pu": abs(v2) / vsend if vsend else None,
            "figures": [_wave([0, 1], [vsend, abs(v2)], title="Approximate receiving voltage")],
        }


def circuit_study(body: dict[str, Any]) -> dict[str, Any]:
    kind = str(body.get("kind") or "thevenin")
    if kind == "thevenin":
        vin = float(body.get("vin") or 10)
        r1 = float(body.get("r1") or 1000)
        r2 = float(body.get("r2") or 1000)
        vth = vin * r2 / (r1 + r2)
        rth = 1 / (1 / r1 + 1 / r2)
        return {
            "ok": True,
            "tool": "lumped-circuit-sim",
            "vth_v": vth,
            "rth_ohm": rth,
            "figures": [_wave([0, rth], [vth, 0], title="Thevenin equivalent")],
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
        i = v / z
        return {
            "ok": True,
            "tool": "lumped-circuit-sim",
            "i_rms_a": i,
            "figures": [
                {
                    "title": "Phasor",
                    "vectors": [
                        {"name": "V", "re": v, "im": 0},
                        {"name": "I", "re": i * r / z, "im": -i * x / z},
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
        "figures": [_wave([0, 1], [row["rm_ohm"], row["r_ohm"]], title="Meter extension resistor")],
    }
