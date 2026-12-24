"""Small pure EE exam solvers (no UI); each returns a dict of numeric results."""

from __future__ import annotations

import cmath
import math
from typing import Any, Literal

import numpy as np

from electrical_engineer.engines.ed_lambda import EdUnit, dispatch_lambda, incremental_cost
from electrical_engineer.engines.power_runner import pandapower_available


def rc_step(v: float, r: float, c: float, t: float) -> dict[str, float]:
    if r <= 0 or c <= 0 or t < 0:
        raise ValueError("R, C must be positive and t >= 0")
    tau = r * c
    vc = v * (1.0 - math.exp(-t / tau))
    i = (v / r) * math.exp(-t / tau)
    return {"tau_s": tau, "vc_V": vc, "i_A": i}


def rl_step(v: float, r: float, l: float, t: float) -> dict[str, float]:
    if r <= 0 or l <= 0 or t < 0:
        raise ValueError("R, L must be positive and t >= 0")
    tau = l / r
    i = (v / r) * (1.0 - math.exp(-t / tau))
    vl = v * math.exp(-t / tau)
    return {"tau_s": tau, "i_A": i, "vl_V": vl}


def rlc_natural(r: float, l: float, c: float, vc0: float, i0: float, t: float) -> dict[str, float]:
    """Parallel RLC (R, L, C in parallel). i0 is inductor current at t=0 (A, into L from top node)."""
    if l <= 0 or c <= 0 or r <= 0 or t < 0:
        raise ValueError("R, L, C must be positive and t >= 0")
    wn = 1.0 / math.sqrt(l * c)
    alpha = 1.0 / (2.0 * r * c)
    zeta = alpha / wn if wn > 0 else 0.0
    dv0 = -(i0 + vc0 / r) / c

    def _branch_currents(vc: float, dvc: float) -> float:
        return -(c * dvc + vc / r)

    if zeta < 1.0 - 1e-12:
        wd = wn * math.sqrt(1.0 - zeta * zeta)
        a = vc0
        b = (dv0 + alpha * vc0) / wd
        expa = math.exp(-alpha * t)
        cos_wd = math.cos(wd * t)
        sin_wd = math.sin(wd * t)
        vc = expa * (a * cos_wd + b * sin_wd)
        dvc = expa * (
            (-alpha * a + b * wd) * cos_wd + (-alpha * b - a * wd) * sin_wd
        )
        damping = "underdamped"
    elif zeta > 1.0 + 1e-12:
        disc = math.sqrt(alpha * alpha - wn * wn)
        s1 = -alpha + disc
        s2 = -alpha - disc
        a_coef = (s2 * vc0 - dv0) / (s2 - s1)
        b_coef = vc0 - a_coef
        vc = a_coef * math.exp(s1 * t) + b_coef * math.exp(s2 * t)
        dvc = a_coef * s1 * math.exp(s1 * t) + b_coef * s2 * math.exp(s2 * t)
        damping = "overdamped"
    else:
        k = dv0 + alpha * vc0
        vc = (vc0 + k * t) * math.exp(-alpha * t)
        dvc = k * math.exp(-alpha * t) - alpha * vc
        damping = "critically_damped"
    i_l = _branch_currents(vc, dvc)
    return {
        "zeta": zeta,
        "damping": damping,
        "vc_V": vc,
        "i_A": i_l,
        "topology": "parallel",
    }


def phasor_pfc(v_line: float, z_load: complex) -> dict[str, float]:
    if v_line <= 0:
        raise ValueError("V_line must be positive")
    z = complex(z_load) if not isinstance(z_load, complex) else z_load
    v_ph = v_line / math.sqrt(3.0)
    i_ph = v_ph / z
    s_va = 3.0 * v_ph * abs(i_ph)
    p_w = 3.0 * v_ph * v_ph * z.real / (abs(z) ** 2)
    q_var = 3.0 * v_ph * v_ph * z.imag / (abs(z) ** 2)
    pf = p_w / s_va if s_va > 0 else 1.0
    q_c_var = -q_var
    return {
        "V_phase_V": v_ph,
        "I_phase_A": abs(i_ph),
        "I_phase_angle_deg": math.degrees(cmath.phase(i_ph)),
        "S_VA": s_va,
        "P_W": p_w,
        "Q_VAR": q_var,
        "pf": pf,
        "Q_c_for_unity_VAR": q_c_var,
    }


def three_phase_balanced(
    v_phase: float,
    i_phase: float,
    *,
    connection: Literal["wye", "delta"] = "wye",
    pf: float = 1.0,
) -> dict[str, float]:
    if connection == "wye":
        v_line = math.sqrt(3.0) * v_phase
        i_line = i_phase
        p_w = math.sqrt(3.0) * v_line * i_line * pf
    else:
        v_line = v_phase
        i_line = math.sqrt(3.0) * i_phase
        p_w = math.sqrt(3.0) * v_line * i_line * pf
    return {
        "connection": connection,
        "V_line_V": v_line,
        "I_line_A": i_line,
        "P_W": p_w,
    }


def transformer_regulation(
    v_rated: float,
    r_pu: float,
    x_pu: float,
    pf_lag: float,
    load_pu: float,
) -> dict[str, float]:
    if v_rated <= 0 or load_pu < 0:
        raise ValueError("invalid transformer inputs")
    if not -1.0 <= pf_lag <= 1.0:
        raise ValueError("pf_lag must be cosine of angle in [-1, 1]")
    sin_phi = math.sqrt(max(0.0, 1.0 - pf_lag * pf_lag))
    reg_frac = load_pu * (r_pu * pf_lag + x_pu * sin_phi)
    reg_percent = 100.0 * reg_frac
    v_full_load = v_rated * (1.0 - reg_frac)
    return {
        "regulation_fraction": reg_frac,
        "regulation_percent": reg_percent,
        "V_full_load_V": v_full_load,
    }


def dc_motor_shunt(v: float, ra: float, kt: float, ke: float, load_t: float) -> dict[str, float]:
    if ra <= 0 or kt <= 0 or ke <= 0:
        raise ValueError("Ra, Kt, Ke must be positive")
    ia = load_t / kt
    ea = v - ia * ra
    if ea < 0:
        raise ValueError("motor stalled or insufficient terminal voltage for load torque")
    omega = ea / ke
    return {"Ia_A": ia, "Ea_V": ea, "omega_rad_s": omega, "speed_rpm": omega * 60.0 / (2.0 * math.pi)}


def induction_air_gap_split(pag: float, s: float, r2p: float) -> dict[str, float]:
    del r2p  # kept for API parity with equivalent-circuit problems
    if pag < 0 or not 0.0 <= s <= 1.0:
        raise ValueError("Pag >= 0 and slip in [0, 1]")
    p_rotor_cu = s * pag
    p_mech = (1.0 - s) * pag
    return {"P_rotor_copper_W": p_rotor_cu, "P_mech_W": p_mech, "slip": s}


def ccm_buck(
    vin: float,
    vout: float,
    l: float,
    c: float,
    fs: float,
    ripple_pct: float,
    *,
    i_out: float = 1.0,
) -> dict[str, float]:
    if vin <= 0 or vout <= 0 or vout >= vin or l <= 0 or fs <= 0 or i_out <= 0:
        raise ValueError("invalid buck CCM inputs")
    d = vout / vin
    delta_i = (vin - vout) * d / (l * fs)
    ripple_actual_pct = 100.0 * delta_i / i_out
    l_for_ripple = (vin - vout) * d / (fs * (ripple_pct / 100.0) * i_out)
    # CCM boundary: half the ripple equals the load current.
    l_min_ccm = (vin - vout) * d / (2.0 * fs * i_out)
    del c  # output cap not needed for duty/L sketch
    return {
        "D": d,
        "delta_I_A": delta_i,
        "ripple_pct": ripple_actual_pct,
        "L_for_target_ripple_H": l_for_ripple,
        "L_min_CCM_H": l_min_ccm,
    }


def _units_from_any(units: Any) -> list[EdUnit]:
    if hasattr(units, "units"):
        return list(units.units)
    out: list[EdUnit] = []
    for u in units:
        if isinstance(u, EdUnit):
            out.append(u)
        else:
            out.append(
                EdUnit(
                    float(u.get("a", 0.0)),
                    float(u["b"]),
                    float(u["c"]),
                    float(u["pmin"]),
                    float(u["pmax"]),
                )
            )
    return out


def _loss_mw(p: list[float], b: list[list[float]]) -> float:
    n = len(p)
    total = 0.0
    for i in range(n):
        for j in range(n):
            total += p[i] * b[i][j] * p[j]
    return total


def _itl(p: list[float], b: list[list[float]]) -> list[float]:
    n = len(p)
    out = [0.0] * n
    for i in range(n):
        out[i] = 2.0 * sum(b[i][j] * p[j] for j in range(n))
    return out


def ed_with_losses(units: Any, b_coeffs: list[list[float]], pd_mw: float, *, max_iter: int = 40) -> dict[str, Any]:
    """λ-iteration with B-loss penalty factors (not Pd + naive fixed loss)."""
    gens = _units_from_any(units)
    n = len(gens)
    if n == 0:
        raise ValueError("at least one unit required")
    b = [list(map(float, row)) for row in b_coeffs]
    if len(b) != n or any(len(row) != n for row in b):
        raise ValueError("B matrix size must match unit count")

    p, lam = dispatch_lambda(gens, pd_mw)
    for _ in range(max_iter):
        itl = _itl(p, b)
        penalty = [1.0 / (1.0 - x) if abs(1.0 - x) > 1e-9 else 1e9 for x in itl]
        p_loss = _loss_mw(p, b)
        p_new, lam = dispatch_lambda(gens, pd_mw + p_loss, penalty)
        if sum(abs(p_new[i] - p[i]) for i in range(n)) < 1e-3 and abs(sum(p_new) - p_loss - pd_mw) < 0.05:
            p = p_new
            break
        p = p_new
    else:
        raise ValueError("loss iteration did not converge")
    ic = [incremental_cost(p[i], gens[i]) for i in range(n)]
    pen = [1.0 / (1.0 - x) if abs(1.0 - x) > 1e-9 else 1e9 for x in _itl(p, b)]
    p_loss = _loss_mw(p, b)
    return {
        "PD": pd_mw,
        "P": p,
        "P_loss": p_loss,
        "lam": lam,
        "penalty_factor": pen,
        "ITL": _itl(p, b),
        "IC": ic,
        "IC_times_L": [ic[i] * pen[i] for i in range(n)],
        "sum_P_minus_loss": sum(p) - p_loss,
    }


def _network(network: dict[str, Any]) -> tuple[float, dict[int, dict[str, Any]], int]:
    """Base MVA, buses by id and the slack id; rejects what the slack + PQ model cannot represent."""
    if not network.get("buses") or not network.get("lines"):
        raise ValueError("network needs buses and lines")
    if network.get("gens") or network.get("generators"):
        raise ValueError("generator (PV) buses are not supported; only slack and PQ")
    buses = {int(b["id"]): b for b in network["buses"]}
    if len(buses) != len(network["buses"]):
        raise ValueError("bus ids must be unique")
    kinds = {i: str(b.get("type", "pq")).lower() for i, b in buses.items()}
    if set(kinds.values()) - {"slack", "pq"} or list(kinds.values()).count("slack") != 1:
        raise ValueError("network needs exactly one slack bus and otherwise pq buses")
    slack = next(i for i, k in kinds.items() if k == "slack")
    return float(network.get("base_mva") or 100.0), buses, slack


def _line_ohm(line: dict[str, Any], buses: dict[int, dict[str, Any]], base_mva: float) -> tuple[float, float, float]:
    """Total series R and X in ohm, and the base impedance of the from bus."""
    vn = buses[int(line["from"])].get("vn_kv")
    if vn is None and ("x_pu" not in line or line.get("r_ohm") or line.get("r_ohm_per_km")):
        raise ValueError("line data in ohm needs vn_kv on the buses")
    # An all-per-unit network gives the same per-unit answer on any voltage base.
    z_base = float(vn or 11.0) ** 2 / base_mva

    def total(q: str) -> float | None:
        if f"{q}_pu" in line:
            return float(line[f"{q}_pu"]) * z_base
        if f"{q}_ohm_per_km" in line:
            return float(line[f"{q}_ohm_per_km"]) * float(line.get("length_km", 1.0))
        return float(line[f"{q}_ohm"]) if f"{q}_ohm" in line else None

    x = total("x")
    if not x:
        raise ValueError("every line needs a nonzero x_pu, x_ohm or x_ohm_per_km")
    return total("r") or 0.0, x, z_base


def _dc_load_flow(network: dict[str, Any]) -> dict[str, Any]:
    """Angles only: the DC model assumes 1 pu voltage everywhere, so it cannot report magnitudes."""
    base_mva, buses, slack = _network(network)
    idx = {bus: k for k, bus in enumerate(b for b in buses if b != slack)}
    p_inj = np.zeros(len(idx))
    for ld in network.get("loads", []):
        if int(ld["bus"]) in idx:
            p_inj[idx[int(ld["bus"])]] -= float(ld.get("p_mw", 0.0)) / base_mva
    b_prime = np.zeros((len(idx), len(idx)))
    for ln in network["lines"]:
        i, j = int(ln["from"]), int(ln["to"])
        _, x, z_base = _line_ohm(ln, buses, base_mva)
        y = z_base / x
        for a in (i, j):
            if a in idx:
                b_prime[idx[a], idx[a]] += y
        if i in idx and j in idx:
            b_prime[idx[i], idx[j]] -= y
            b_prime[idx[j], idx[i]] -= y
    try:
        theta = np.linalg.solve(b_prime, p_inj)
    except np.linalg.LinAlgError as exc:
        raise ValueError("a bus is not connected to the slack") from exc
    rad = {bus: float(theta[idx[bus]]) if bus in idx else 0.0 for bus in buses}
    return {
        "ok": True,
        "tool": "dc-approx",
        "buses": [{"bus": b, "va_degree": math.degrees(t)} for b, t in rad.items()],
        "angles_rad": list(rad.values()),
    }


def _pp_from_network_dict(network: dict[str, Any]) -> tuple[Any, dict[int, int]]:
    import pandapower as pp

    base_mva, buses, slack = _network(network)
    net = pp.create_empty_network(sn_mva=base_mva)
    bus_map = {
        i: pp.create_bus(net, vn_kv=float(b.get("vn_kv", 11.0)), name=str(b.get("name", i)))
        for i, b in buses.items()
    }
    pp.create_ext_grid(net, bus_map[slack], vm_pu=float(buses[slack].get("vm_pu", 1.0)))
    for ln in network["lines"]:
        r, x, _ = _line_ohm(ln, buses, base_mva)
        pp.create_line_from_parameters(
            net,
            from_bus=bus_map[int(ln["from"])],
            to_bus=bus_map[int(ln["to"])],
            length_km=1.0,
            r_ohm_per_km=r,
            x_ohm_per_km=x,
            c_nf_per_km=0.0,
            max_i_ka=1.0,
        )
    for ld in network.get("loads", []):
        pp.create_load(
            net,
            bus_map[int(ld["bus"])],
            p_mw=float(ld.get("p_mw", 0.0)),
            q_mvar=float(ld.get("q_mvar", 0.0)),
        )
    return net, bus_map


def load_flow_json(network: dict[str, Any]) -> dict[str, Any]:
    if pandapower_available() and network.get("force_dc") is not True:
        import pandapower as pp

        net, bus_map = _pp_from_network_dict(network)
        try:
            pp.runpp(net)
        except pp.LoadflowNotConverged as exc:
            raise ValueError(f"load flow did not converge: {exc}") from exc
        table = [
            {
                "bus": i,
                "vm_pu": float(net.res_bus.vm_pu.at[k]),
                "va_degree": float(net.res_bus.va_degree.at[k]),
            }
            for i, k in bus_map.items()
        ]
        return {"ok": True, "tool": "pandapower", "buses": table}
    return _dc_load_flow(network)


def z_inverse(spec: dict[str, Any]) -> dict[str, Any]:
    """Partial fractions of H(z) in z^-1: sum r_k/(1 - p_k z^-1) + direct terms.

    A repeated pole p has residues for 1/(1 - p z^-1) and then 1/(1 - p z^-1)^2.
    """
    from scipy.signal import residuez

    den = [float(x) for x in spec["den"]]
    num = [float(x) for x in spec.get("num", [1.0])]
    order = len(den) - 1
    if order not in (1, 2):
        raise ValueError("z_inverse supports order <= 2")
    if den[0] == 0 or den[-1] == 0:
        raise ValueError("first and last denominator coefficients must be nonzero")
    num = [x / den[0] for x in num]
    den = [x / den[0] for x in den]
    residues, poles, direct = residuez(num, den, tol=1e-6)
    return {
        "poles_z_inv": [{"re": float(p.real), "im": float(p.imag)} for p in poles],
        "residues": [{"re": float(r.real), "im": float(r.imag)} for r in residues],
        "direct": [float(np.real(k)) for k in direct],
        "diff_eq_num": num + [0.0] * (order + 1 - len(num)),
        "diff_eq_den": den,
    }


def breakaway_real_axis(*, poles: list[float], zeros: list[float] | None = None) -> list[float]:
    """Real-axis breakaway/in points of 1 + K N/D = 0 for K >= 0, in the order K reaches them."""
    d, n = np.atleast_1d(np.poly(poles)), np.atleast_1d(np.poly(zeros or []))
    # K = -D/N, so dK/ds = 0 where D'N - DN' = 0.
    roots = np.roots(np.polysub(np.polymul(np.polyder(d), n), np.polymul(d, np.polyder(n))))
    points: dict[float, float] = {}
    for s in (float(x.real) for x in roots if abs(x.imag) < 1e-6):
        gain_den = float(np.polyval(n, s))
        if abs(gain_den) < 1e-9:
            continue
        k = -float(np.polyval(d, s)) / gain_den
        if k >= -1e-9 and not any(abs(s - q) < 1e-6 for q in points):
            points[s] = k
    return sorted(points, key=points.__getitem__)


def steady_state_error_type(system_type: int, gain: float) -> dict[str, float]:
    if gain <= 0:
        raise ValueError("gain must be positive")
    if system_type == 0:
        return {"type": 0, "Kp": gain, "ess_step": 1.0 / (1.0 + gain)}
    if system_type == 1:
        return {"type": 1, "Kv": gain, "ess_step": 0.0, "ess_ramp": 1.0 / gain}
    if system_type == 2:
        return {"type": 2, "Ka": gain, "ess_step": 0.0, "ess_ramp": 0.0, "ess_parabolic": 1.0 / gain}
    raise ValueError("system_type must be 0, 1, or 2")
