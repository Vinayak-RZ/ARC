"""Which inputs a problem leaves out that an engine would fill with its built-in example values.

An answer computed from example values is the answer to another problem, so the runner stops the
node and names what is missing instead.
"""

from __future__ import annotations

from typing import Any

# Each entry: what to call the input, then the problem keys that supply it.
Need = tuple[str, ...]

_Z1 = ("positive-sequence impedance", "z1_pu")
_Z2 = ("negative-sequence impedance", "z2_pu")
_Z0 = ("zero-sequence impedance", "z0_pu")
_DC_DRIVE: tuple[Need, ...] = (
    ("supply voltage", "v_dc", "voltage"),
    ("armature resistance", "ra_ohm", "armature_r"),
    ("torque constant", "k_torque", "ke"),
    ("load torque", "t_load_nm", "load_torque"),
)
_SLIP_DRIVE: tuple[Need, ...] = (
    ("frequency", "f_hz"),
    ("poles", "poles"),
    ("rated torque", "t_rated_nm"),
    ("rated slip", "slip_rated"),
    ("load torque", "t_load_nm"),
)
_MOTOR_CIRCUIT: tuple[Need, ...] = (
    ("frequency", "f_hz"),
    ("poles", "poles"),
    ("line voltage", "v_line_v", "v_ll"),
    ("slip", "slip"),
    ("stator resistance", "r1_ohm"),
    ("stator reactance", "x1_ohm"),
    ("rotor resistance", "r2p_ohm", "r2_prime_ohm", "r2_ohm"),
    ("rotor reactance", "x2p_ohm", "x2_prime_ohm", "x2_ohm"),
    ("magnetising reactance", "xm_ohm"),
)
_CIRCUIT_KINDS: dict[str, tuple[Need, ...]] = {
    "voltage_divider": (("input voltage", "vin"), ("R1", "r1"), ("R2", "r2")),
    "ohms_law": (("voltage", "v"), ("resistance", "r")),
}
# The two RLC engines read different short names, so each lists only what it reads.
_RLC_DERIVE: tuple[Need, ...] = (
    ("step voltage", "v_step", "vin"),
    ("R", "r_ohm", "r"),
    ("L", "l_h", "l"),
    ("C", "c_f", "c"),
)
_RLC_ANALYTIC: tuple[Need, ...] = (
    ("step voltage", "v_step", "V"),
    ("R", "r_ohm", "R"),
    ("L", "l_h", "L"),
    ("C", "c_f", "C"),
)
_NEEDS: dict[str, tuple[Need, ...]] = {
    "run-protection-study": (
        ("CT primary current", "ct_primary_a", "ct_primary"),
        ("CT secondary current", "ct_secondary_a", "ct_secondary"),
        ("relay pickup", "relay_pickup_a", "pickup_secondary_a"),
        ("fault current", "fault_current_a", "i_fault_a"),
    ),
    "run-digital-control": (
        ("discrete transfer function", "num", "continuous_num"),
        ("sample time", "ts", "sample_time"),
    ),
    "run-rlc-analytic": _RLC_ANALYTIC,
    "run-symmetrical-fault-base": (("network elements", "elements"),),
    "run-smib-swing": (
        ("inertia constant H", "h_mj_mva"),
        ("frequency", "f0_hz"),
        ("mechanical power", "pm_pu"),
        ("pre-fault Pmax", "pmax_pre_pu"),
        ("during-fault Pmax", "pmax_fault_pu"),
        ("post-fault Pmax", "pmax_post_pu"),
    ),
    "run-agc-two-area": (
        ("controller gain, load step or area data", "K", "dpl_mw", "dpl1_pu", "dpl2_pu", "area1", "area2"),
    ),
    "run-ed-lambda": (("demand", "PD", "pd_mw"), ("generator cost data", "units", "b")),
    "run-primary-steady": (
        ("load step", "dpl_mw", "load_step_mw"),
        ("area 1 frequency bias", "beta1"),
        ("area 2 frequency bias", "beta2"),
    ),
}
# Studies of one published reference case: run without a problem, they mean that case.
_REFERENCE_CASES = {"run-smib-swing", "run-agc-two-area", "run-ed-lambda", "run-primary-steady"}


def _needs(activity: str, problem: dict[str, Any]) -> tuple[Need, ...]:
    if activity == "run-circuit-derive" and problem.get("kind") == "series_rlc":
        return _RLC_DERIVE
    if activity in {"check-numeric", "run-circuit-derive"} and not (
        {"solver", "check_kind", "cir", "netlist_path"} & set(problem)
    ):
        return _CIRCUIT_KINDS.get(str(problem.get("kind") or ""), ())
    if activity == "run-load-flow" and "elements" not in problem:
        from electrical_engineer.engines.sequence_fault import _norm_fault

        if not problem.get("fault_type"):
            return (("fault type", "fault_type"), _Z1, _Z2, _Z0)
        try:
            fault = _norm_fault(str(problem["fault_type"]))
        except ValueError:
            return ()  # the engine names the fault types it knows
        return {"3PH": (_Z1,), "LL": (_Z1, _Z2)}.get(fault, (_Z1, _Z2, _Z0))
    if activity == "run-drives-study":
        kind = str(problem.get("kind") or problem.get("machine") or "dc").lower()
        if kind in {"dc", "dc_motor", "separately_excited"}:
            return _DC_DRIVE
        return _SLIP_DRIVE if kind in {"im", "induction", "im_slip"} else _MOTOR_CIRCUIT
    if activity in {"run-python-control", "seed-control-lab"}:
        given = set(problem)
        if activity == "seed-control-lab" and "golden" in given:  # a named plant
            return ()
        if not (given >= {"num", "den"} or "tf" in given or given >= {"k", "tau"}):
            return (("transfer function", "tf"),)
    return _NEEDS.get(activity, ())


def missing_inputs(activity: str, problem: dict[str, Any], inputs: dict[str, Any]) -> list[str]:
    """Names of the inputs ``activity`` would make up; empty when it has what it needs."""
    if not problem and activity in _REFERENCE_CASES:
        return []
    if activity in {"verify-circuit-spice", "seed-circuit-lab"}:  # nothing was derived to check
        return [n for v in inputs.values() if isinstance(v, dict) for n in v.get("missing_inputs") or []]
    given = {k: v for k, v in problem.items() if v is not None and v != ""}
    if activity == "run-python-control":  # a composed block diagram hands over num and den
        for v in inputs.values():
            if isinstance(v, dict) and v.get("num") is not None and v.get("den") is not None:
                given |= {"num": v["num"], "den": v["den"]}
    return [
        f"{name} ({keys[0]})"
        for name, *keys in _needs(activity, given)
        if not set(keys) & set(given)
    ]
