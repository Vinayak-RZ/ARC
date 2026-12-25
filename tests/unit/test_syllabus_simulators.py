"""Each syllabus simulator is its own module with KIND, PARAMS and run, and checks its inputs."""

from __future__ import annotations

import ast
import cmath
import inspect
import math

import pytest

from electrical_engineer.studio_kernel import simulators
from electrical_engineer.studio_kernel.mcp_tools import handle_tool


@pytest.mark.parametrize("kind", simulators.KINDS)
def test_every_simulator_runs_on_its_defaults(kind: str) -> None:
    out = simulators.run(kind, {"skip_svg": True})
    assert out.get("ok") is not False, out
    assert out.get("figures") or out.get("figure_svg") is not None or len(out) > 1


@pytest.mark.parametrize("kind", simulators.KINDS)
def test_params_declare_every_input_the_simulator_reads(kind: str) -> None:
    mod = simulators.module(kind)
    tree = ast.parse(inspect.getsource(mod))
    read = {
        n.args[0].value
        for n in ast.walk(tree)
        if isinstance(n, ast.Call)
        and isinstance(n.func, ast.Attribute)
        and n.func.attr == "get"
        and isinstance(n.func.value, ast.Name)
        and n.func.value.id in ("body", "p")
        and n.args
        and isinstance(n.args[0], ast.Constant)
        and isinstance(n.args[0].value, str)
    }
    declared = set(simulators.params_schema(kind)["properties"])
    assert read <= declared, f"{kind} reads undeclared params {sorted(read - declared)}"


def test_bad_inputs_are_errors_not_exceptions() -> None:
    assert simulators.run("dcdc", {"vin": "lots"})["error"] == "dcdc: vin must be number, not 'lots'"
    assert "buck" in simulators.run("dcdc", {"topology": "flyback"})["error"]  # the simulator's own message
    assert simulators.run("dcdc", {"vin": "", "skip_svg": True})["ok"] is True  # empty means default, as before
    assert simulators.run("nope", {})["ok"] is False
    assert simulators.run("dcdc", {"vin": "24", "skip_svg": True})["vo_v"] == pytest.approx(9.6)  # numeric strings still work
    assert handle_tool("syllabus_simulate", {"studio": "dcdc", "params": [1]})["ok"] is False


def test_tool_schema_lists_the_kinds_and_their_inputs() -> None:
    from electrical_engineer.studio_kernel.mcp_tools import TOOL_DEFS

    tool = TOOL_DEFS[0]
    assert tool["inputSchema"]["properties"]["studio"]["enum"] == list(simulators.KINDS)
    assert "- dcdc: topology=buck|boost|buck-boost, vin" in tool["description"]


def test_http_lists_schemas_and_rejects_bad_params(tmp_path) -> None:
    from fastapi.testclient import TestClient

    from electrical_engineer.ui_server.app import create_app

    client = TestClient(create_app(tmp_path))
    kinds = client.get("/api/syllabus").json()["kinds"]
    assert set(kinds) == set(simulators.KINDS) and "vin" in kinds["dcdc"]["properties"]
    bad = client.post("/api/syllabus/dcdc", json={"vin": "lots"})
    assert bad.status_code == 400 and "vin" in bad.json()["error"]
    assert client.post("/api/syllabus/meter", json={"skip_svg": True}).json()["ok"] is True


def _run(studio: str, **params):
    out = simulators.run(studio, {"skip_svg": True, **params})
    assert out.get("ok") is not False, out
    return out


def test_an_explicit_zero_is_not_replaced_by_the_default() -> None:
    matched = _run("smith", zl_re=50, zl_im=0, z0=50)
    assert (matched["gamma_mag"], matched["vswr"]) == (0, 1)
    assert _run("smith", zl_re=0, zl_im=0)["gamma_re"] == -1  # short circuit
    ac = _run("circuit", kind="ac", v_rms=10, r_ohm=10, x_ohm=0)
    assert (ac["z_ohm"], ac["pf"], ac["i_rms_a"]) == (10, 1, 1)
    assert _run("circuit", kind="ac", r_ohm=0, x_ohm=10)["pf"] == 0
    short = _run("circuit", kind="thevenin", vin=10, r1=1000, r2=0)
    assert (short["vth_v"], short["rth_ohm"], short["isc_a"]) == (0, 0, pytest.approx(0.01))
    assert _run("power", p_mw=0, q_mvar=0)["vm_pu"] == pytest.approx(1)
    dc = _run("machine", kind="dc", v=220, ra=0, kt=1.2, t_load=0)
    assert (dc["ia_a"], dc["omega_rad_s"]) == (0, pytest.approx(220 / 1.2))
    assert _run("machine", kind="synchronous", i=0)["regulation_percent"] == pytest.approx(0)
    assert _run("machine", kind="transformer", load_frac=0)["eta_percent"] == 0
    assert _run("inverter", kind="spwm", ma=0)["ma"] == 0
    assert _run("idmt", tms=0)["t_operate_s"] == 0
    assert _run("digital", delay_ns=0)["path_ns"] == 0
    assert _run("digital", gates=[])["path_ns"] == 0
    assert _run("bridge", kind="wheatstone", r3=0)["unknown"] == 0


@pytest.mark.parametrize(
    ("kind", "params"),
    [
        ("dcdc", {"duty": 0}),
        ("dcdc", {"r_ohm": 0}),
        ("smith", {"z0": 0}),
        ("circuit", {"kind": "ac", "r_ohm": 0, "x_ohm": 0}),
        ("circuit", {"kind": "load_line", "r_ohm": 0}),
        ("bridge", {"r4": 0}),
        ("signals", {"kind": "sampling", "fs_hz": 0}),
        ("signals", {"kind": "convolution", "x": []}),
        ("machine", {"kind": "dc", "kt": 0}),
        ("machine", {"kind": "induction", "slip": 0}),
        ("inverter", {"kind": "spwm", "mf": 0}),
        ("power", {"v_kv": 0}),
        ("rectifier", {"r_ohm": 0}),
        ("idmt", {"plug_setting": 0}),
        ("meter", {"rm": 0}),
    ],
)
def test_a_zero_with_no_answer_is_an_error(kind: str, params: dict) -> None:
    out = simulators.run(kind, {"skip_svg": True, **params})
    assert out["ok"] is False and out["error"]


def _mean_vo_on_r(topology: str, v_ll: float, alpha_deg: float) -> float:
    """Average one pulse of the output voltage on a resistor, which cannot go negative."""
    import numpy as np

    if topology == "full3":  # line voltage; natural commutation at 60 deg, pulse 60 deg long
        start, width, peak = 60, 60, math.sqrt(2) * v_ll
    else:  # phase voltage; natural commutation at 30 deg, pulse 120 deg long
        start, width, peak = 30, 120, math.sqrt(2 / 3) * v_ll
    n = 20_000
    theta = np.radians(start + alpha_deg + (np.arange(n) + 0.5) * width / n)
    return float(np.maximum(peak * np.sin(theta), 0).mean())


@pytest.mark.parametrize("topology", ["hw3", "full3"])
@pytest.mark.parametrize("alpha", [0, 20, 45, 70, 90, 110, 130, 160])
def test_three_phase_rectifier_on_r_matches_the_waveform_mean(topology: str, alpha: float) -> None:
    vo = _run("rectifier", topology=topology, load="R", v_rms=400, alpha_deg=alpha)["vo_v"]
    assert vo == pytest.approx(_mean_vo_on_r(topology, 400, alpha), abs=0.01)


def test_rectifier_named_values() -> None:
    assert _run("rectifier", topology="full3", load="R", v_rms=400, alpha_deg=110)["vo_v"] == pytest.approx(8.207, abs=0.01)
    # A passive RL load cannot hold a negative mean; a constant-current (inverting) one can.
    assert _run("rectifier", topology="full3", load="RL", v_rms=400, alpha_deg=110)["vo_v"] == 0
    assert _run("rectifier", topology="full3", load="CC", v_rms=400, alpha_deg=110)["vo_v"] == pytest.approx(-184.76, abs=0.01)
    # Overlap: cos(mu) = 1 - 2 w Ls Io / Vm at the given frequency
    mu = _run("rectifier", topology="full1", load="CC", v_rms=230, alpha_deg=0, ls_h=0.002, io_a=10, f_hz=60)["overlap_deg"]
    want = math.degrees(math.acos(1 - 2 * 2 * math.pi * 60 * 0.002 * 10 / (math.sqrt(2) * 230)))
    assert mu == pytest.approx(want)


@pytest.mark.parametrize(("topology", "want"), [("buck", 75e-6), ("boost", 14.0625e-6), ("buck-boost", 56.25e-6)])
def test_dcdc_critical_inductance_is_the_ccm_boundary(topology: str, want: float) -> None:
    """At L = Lcrit the mean inductor current is half its ripple. Buck: 9 V * 0.25 / (50 kHz * 0.6 A) = 75 uH."""
    p = {"topology": topology, "vin": 12, "duty": 0.25, "fs_hz": 50e3, "r_ohm": 10}
    out = _run("dcdc", **p)
    assert out["lcrit_h"] == pytest.approx(want)
    edge = _run("dcdc", **p, l_h=want)
    mean_il = abs(edge["vo_v"]) / 10 / (1 if topology == "buck" else 0.75)
    assert edge["delta_il_a"] / 2 == pytest.approx(mean_il)


@pytest.mark.parametrize("kind", ["wheatstone", "kelvin", "maxwell", "hay", "schering"])
def test_every_bridge_is_really_balanced(kind: str) -> None:
    """Put the answer back in the bridge: no voltage across the detector means Z1 Z4 = Z2 Z3."""
    r2, r3, r4, c, f = 220.0, 1500.0, 330.0, 0.47e-6, 800.0
    out = _run("bridge", kind=kind, r2=r2, r3=r3, r4=r4, c3=c, f_hz=f)
    jw = 2j * math.pi * f
    unknown, cap = out["unknown"], 1 / (jw * c)
    z1 = {"Rx": lambda: unknown, "Lx": lambda: out["rx_ohm"] + jw * unknown, "Cx": lambda: 1 / (jw * unknown)}[out["unknown_name"]]()
    z3 = cap if kind == "schering" else r3
    z4 = {"maxwell": r4 * cap / (r4 + cap), "hay": r4 + cap}.get(kind, r4)
    assert abs(z1 * z4 - r2 * z3) < 1e-9 * abs(r2 * z3)


def test_two_bus_voltage_satisfies_the_circuit_at_any_load() -> None:
    """It once took the load current from the sending voltage, which is only right for a tiny load."""
    from electrical_engineer.studio_kernel.simulators.power import run

    for v, r, x, p, q in [(11, 1, 2, 1, 0.2), (11, 1, 2, 10, 3), (33, 0, 10, 40, -5), (11, 5, 5, 0, 0), (11, 1, 2, -4, 0)]:
        out = run({"v_kv": v, "r_ohm": r, "x_ohm": x, "p_mw": p, "q_mvar": q})
        vr = cmath.rect(out["vr_kv"], math.radians(out["angle_deg"]))
        current = (complex(p, q) / vr).conjugate()
        assert abs(vr + current * complex(r, x) - v) < 1e-9 * v
        assert out["loss_mw"] == pytest.approx(abs(current) ** 2 * r)


def test_two_bus_collapses_at_the_known_limit() -> None:
    """With no resistance and unity power factor the most a line can carry is V^2 / 2X."""
    from electrical_engineer.studio_kernel.simulators.power import run

    limit = 11**2 / (2 * 2)
    assert run({"v_kv": 11, "r_ohm": 0, "x_ohm": 2, "p_mw": limit * 0.9999, "q_mvar": 0})["vm_pu"] == pytest.approx(math.sqrt(0.5), rel=0.02)
    with pytest.raises(ValueError, match="collapses"):
        run({"v_kv": 11, "r_ohm": 0, "x_ohm": 2, "p_mw": limit * 1.0001, "q_mvar": 0})


def test_diode_load_line_has_a_diode_in_it() -> None:
    from electrical_engineer.studio_kernel.simulators.circuit import run

    out = run({"kind": "load_line", "vin": 5, "r_ohm": 1000})
    assert 0.6 < out["v_d"] < 0.75
    assert out["i_a"] == pytest.approx(1e-14 * math.expm1(out["v_d"] / 0.02585), rel=1e-6)
    assert out["v_d"] + 1000 * out["i_a"] == pytest.approx(5)
    assert run({"kind": "load_line", "vin": 0.3, "r_ohm": 10})["v_d"] == pytest.approx(0.3, abs=1e-6)  # too little to turn it on


def _switched(topology: str, vin: float, duty: float, l_h: float, c_f: float, fs_hz: float, r_ohm: float) -> tuple[float, float, float]:
    """Step an ideal converter through time until it repeats. Mean output, current ripple, output ripple."""
    n, cycles = 1000, 2000  # 40 ms: eight times the longest R*C here, so it has settled
    h = 1 / fs_hz / n
    i, v = 0.0, 0.0
    for cycle in range(cycles):
        seen_i, seen_v = [], []
        for k in range(n):
            on = k < duty * n
            if topology == "buck":
                push, feeds = (vin - v if on else -v), True
            else:
                push, feeds = (vin if on else (vin if topology == "boost" else 0) - v), not on
            i = max(0.0, i + h * push / l_h)
            v += h * ((i if feeds else 0.0) - v / r_ohm) / c_f
            if cycle == cycles - 1:
                seen_i.append(i)
                seen_v.append(v)
    return sum(seen_v) / n, max(seen_i) - min(seen_i), max(seen_v) - min(seen_v)


@pytest.mark.parametrize("topology", ["buck", "boost", "buck-boost"])
@pytest.mark.parametrize(("l_h", "r_ohm", "flows"), [(1e-5, 50, False), (2e-4, 5, True)])
def test_converter_agrees_with_a_switched_circuit(topology: str, l_h: float, r_ohm: float, flows: bool) -> None:
    """When the current stops in each cycle the usual formulas are wrong. They once gave 6 V in place of 11."""
    from electrical_engineer.studio_kernel.simulators.dcdc import run

    p = {"vin": 12, "duty": 0.5, "l_h": l_h, "c_f": 1e-4, "fs_hz": 5e4, "r_ohm": r_ohm}
    out = run({"topology": topology, **p, "skip_svg": True})
    volts, amps, ripple = _switched(topology, **p)
    assert out["ccm"] is flows
    assert abs(out["vo_v"]) == pytest.approx(volts, rel=0.01)
    assert out["delta_il_a"] == pytest.approx(amps, rel=0.01)
    if topology == "buck" or not flows:
        assert out["delta_vo_v"] == pytest.approx(ripple, rel=0.03)
    current = out["figures"][2]["y"]
    assert max(current) == pytest.approx(out["delta_il_a"] + min(current), rel=0.02)


@pytest.mark.parametrize("topology", ["hw1", "semi1", "full1", "hw3", "semi3", "full3"])
@pytest.mark.parametrize("load", ["R", "RL", "CC"])
@pytest.mark.parametrize("alpha", [0, 30, 50, 75, 100, 140])
def test_rectifier_draws_the_converter_that_was_chosen(topology: str, load: str, alpha: float) -> None:
    """Every choice once drew the single-phase bridge. The curve's own mean must be the stated output."""
    out = _run("rectifier", topology=topology, load=load, v_rms=400, alpha_deg=alpha, skip_svg=True)
    curve = out["figures"][1]["y"][360:720]
    peak = 400 * 2**0.5
    assert sum(curve) / 360 == pytest.approx(out["vo_v"], abs=0.012 * peak)


@pytest.mark.parametrize("topology", ["semi1", "full1", "hw3", "semi3", "full3"])
@pytest.mark.parametrize("alpha", [0, 40, 75])
def test_source_inductance_lowers_the_output_by_the_notch_that_is_drawn(topology: str, alpha: float) -> None:
    args = {"topology": topology, "load": "CC", "v_rms": 400, "alpha_deg": alpha, "r_ohm": 10, "skip_svg": True}
    ideal, real = _run("rectifier", **args), _run("rectifier", ls_h=0.01, **args)
    assert real["overlap_deg"] > 1
    assert real["vo_v"] < ideal["vo_v"] - 5
    assert sum(real["figures"][1]["y"][360:720]) / 360 == pytest.approx(real["vo_v"], abs=0.015 * 400 * 2**0.5)
    assert real["figures"][2]["y"][0] * 10 == pytest.approx(real["vo_v"])  # the current is what the load draws


@pytest.mark.parametrize("mf", [3, 9, 15, 39, 101])
@pytest.mark.parametrize("ma", [0.2, 0.8, 1.0])
def test_inverter_harmonics_match_the_wave_sampled_finely(mf: int, ma: float) -> None:
    """A coarse sampling once gave 85 V at the default setting, where theory gives ma * Vdc = 80 V."""
    out = _run("inverter", kind="spwm", vdc=100, ma=ma, mf=mf)
    n = 400 * mf
    wave = []
    for k in range(n):
        p = ((k + 0.5) / n * mf) % 1
        carrier = 4 * p - 1 if p < 0.5 else 3 - 4 * p
        wave.append(100.0 if ma * math.sin(2 * math.pi * (k + 0.5) / n) >= carrier else -100.0)
    for bar in out["figures"][1]["bars"]:
        turn = sum(v * cmath.exp(-2j * math.pi * bar["h"] * (k + 0.5) / n) for k, v in enumerate(wave))
        assert bar["mag"] == pytest.approx(2 * abs(turn) / n, abs=0.6)
    if mf >= 9:
        assert out["v1_peak_v"] == pytest.approx(100 * ma, abs=0.2)


def test_square_wave_inverter() -> None:
    out = _run("inverter", kind="six-step", vdc=100, r_ohm=20)
    assert [b["mag"] for b in out["figures"][1]["bars"]] == pytest.approx([400 / math.pi / h for h in (1, 3, 5, 7)])
    assert max(out["figures"][2]["y"]) == pytest.approx(5)


def test_an_inductor_smooths_the_inverter_current() -> None:
    """Its fundamental is ma * Vdc / |Z|, and it repeats from one cycle to the next."""
    out = _run("inverter", kind="spwm", vdc=100, ma=0.8, mf=21, r_ohm=10, l_h=0.02, f_hz=50)
    fig = out["figures"][2]
    t, i = fig["x"], fig["y"]
    assert i[0] == pytest.approx(i[-1])
    turn = sum((t[n] - t[n - 1]) * (i[n] + i[n - 1]) / 2 * cmath.exp(-2j * math.pi * (t[n] + t[n - 1]) / 2 / 20) for n in range(1, len(t)))
    assert 2 * abs(turn) / 40 == pytest.approx(80 / abs(10 + 2j * math.pi * 50 * 0.02), rel=0.005)
    flat = _run("inverter", kind="spwm", vdc=100, ma=0.8, mf=21, r_ohm=10, l_h=1e-7)["figures"][2]["y"]
    assert max(flat) == pytest.approx(10, rel=1e-3)
