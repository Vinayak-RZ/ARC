"""MNA answers against closed forms or scipy integration of the circuit's own equations."""

from __future__ import annotations

import json
import math
from pathlib import Path

import pytest
from scipy.integrate import solve_ivp
from scipy.optimize import brentq

from electrical_engineer.engines.circuit_derive import derive
from electrical_engineer.engines.circuit_mna import MnaError, mna_solve, parse_number
from electrical_engineer.engines.ee_v2_runner import solve_ee_v2


def solve(deck: str, probe: str = "v(2)", analysis: str = "dc", **kw) -> float:
    return mna_solve(deck.replace("; ", "\n"), probe=probe, analysis=analysis, **kw)["value"]


def approx(x: float):
    return pytest.approx(x, rel=1e-7, abs=1e-9)


# 10 V through 1k + 1k: half the source, whether the series element is a DC inductor or a 0-ohm link.
@pytest.mark.parametrize("link", ["L1 2 3 1m", "R0 2 3 0", "V0 2 3 0"])
def test_dc_shorts_conduct(link: str) -> None:
    deck = f"V1 1 0 DC 10; R1 1 2 1k; {link}; R2 3 0 1k"
    assert solve(deck, "v(3)") == approx(5.0)
    assert solve(deck, f"i({link.split()[0]})") == approx(5e-3)


def test_dc_capacitor_is_open() -> None:
    assert solve("V1 1 0 DC 10; R1 1 2 1k; R2 2 0 1k; C1 2 0 1u") == approx(5.0)


@pytest.mark.parametrize(
    ("token", "value"),
    [
        ("10V", 10), ("500m", 0.5), ("1k", 1e3), ("2.2MEGohm", 2.2e6), ("1M", 1e-3), ("10uF", 1e-5), ("4.7µ", 4.7e-6),
        ("3mil", 76.2e-6), ("-1e-3", -1e-3), ("1.5e3k", 1.5e6), (".5", 0.5), ("2T", 2e12), ("7n", 7e-9), ("5ohm", 5),
    ],
)  # fmt: skip
def test_spice_numbers(token: str, value: float) -> None:
    assert parse_number(token) == pytest.approx(value, rel=1e-12)
    assert solve(f"V1 2 0 {token}; R1 2 0 1") == pytest.approx(value, rel=1e-9)


@pytest.mark.parametrize("token", ["4k7", "nan", "inf", "SIN(0 1 50)", "PULSE(0 5 0 1n 1n 1m 2m)", "{vin}", ""])
def test_unreadable_source_values_are_rejected(token: str) -> None:
    with pytest.raises(MnaError):
        solve(f"V1 2 0 {token}; R1 2 0 1")


def test_probes() -> None:
    deck = "V1 In gnd DC 10; R1 In Out 1k; R2 Out 0 3k"
    assert solve(deck, "v(Out)") == approx(7.5)
    assert solve(deck, "v(in,out)") == approx(2.5)
    assert solve(deck, "v(out, in)") == approx(-2.5)
    assert solve(deck, "i(V1)") == approx(-2.5e-3)  # SPICE sign
    for bad in ("v(9)", "v(in,9)", "i(R1)", "p(R1)", "mag(v(in)"):
        with pytest.raises(MnaError):
            solve(deck, bad)


@pytest.mark.parametrize(
    "deck",
    [
        "V1 1 0 DC 2; R1 1 0 1k; R2 2 3 1k",  # floating pair
        "V1 2 0 DC 2; V2 2 0 DC 3; R1 2 0 1k",  # contradictory sources
        "V1 2 0 DC 2; L1 2 0 1m",  # shorted source
        "V1 1 0 DC 5; R1 1 2 1k; Q1 2 1 0 BC547; R2 2 0 1k",
        "V1 1 0 DC 5; F1 0 2 V1 10; R1 1 0 1k; R2 2 0 1k",
        "V1 1 0 DC 5; R1 1 2; R2 2 0 1k",
        "V1 1 0 DC 5; R1 1 2 1k; R1 2 0 1k",
        ".param x=1; V1 1 0 DC 5; R1 1 2 1k; R2 2 0 1k",
        "* only a comment",
    ],
)
def test_unsolvable_or_unsupported_decks_are_rejected(deck: str) -> None:
    with pytest.raises(MnaError):
        solve(deck)


def _series_rlc(r: float, l: float, c: float, v: float, i0: float, v0: float, t: float) -> float:
    rhs = lambda _t, y: [(v - y[1] - r * y[0]) / l, y[0] / c]
    return float(solve_ivp(rhs, (0, t), [i0, v0], rtol=1e-11, atol=1e-13).y[1, -1])


def test_series_rlc_step_matches_integration() -> None:
    deck = "V1 1 0 DC 10; R1 1 2 10; L1 2 3 1m; C1 3 0 1u"
    ref = _series_rlc(10, 1e-3, 1e-6, 10, 0, 0, 1e-4)
    assert ref == pytest.approx(16.0457, abs=1e-4)
    assert solve(deck, "v(3)", "tran", t_s=1e-4) == pytest.approx(ref, rel=1e-7)
    ref = _series_rlc(10, 1e-3, 1e-6, 10, 0.2, -3, 1e-4)
    for ic in (deck + "; .ic v(3)=-3 i(L1) = 200m", "V1 1 0 10; R1 1 2 10; L1 2 3 1m IC=0.2; C1 3 0 1u IC = -3"):
        assert solve(ic, "v(3)", "tran", t_s=1e-4) == pytest.approx(ref, rel=1e-7)


E1 = math.exp(-1)


@pytest.mark.parametrize(
    ("deck", "probe", "t", "value"),
    [
        ("V1 1 0 DC 10; C1 1 2 1u; R1 2 0 1k", "v(2)", 1e-3, 10 * E1),  # high-pass
        ("V1 1 0 DC 10; C1 1 2 1u; R1 2 0 1k", "v(2)", 0, 10),
        ("V1 1 0 DC 10; R1 1 2 1k; C1 2 0 1u", "v(2)", 1e-3, 10 * (1 - E1)),
        ("V1 1 0 DC 10; R1 1 2 1k; C1 2 0 1u", "v(1)", 1e-3, 10),
        ("V1 1 0 DC 10; R1 1 2 1k; R2 2 0 1k; C1 2 0 1u", "v(2)", 5e-4, 5 * (1 - E1)),  # tau = (R1||R2) C
        ("V1 1 0 DC 10; R1 1 2 1k; R2 2 0 1k; L1 2 0 1", "v(2)", 2e-3, 5 * E1),  # tau = L/(R1||R2)
        ("V1 1 0 DC 10; L1 1 2 1; R1 2 0 1k", "v(2)", 1e-3, 10 * (1 - E1)),
        ("V1 1 0 DC 12; R1 1 2 100; L1 2 0 200m", "i(L1)", 0.01, 0.12 * (1 - math.exp(-5))),
        ("V1 1 0 DC 12; R1 1 2 100; L1 2 0 200m", "i(V1)", 0.01, -0.12 * (1 - math.exp(-5))),
        ("V1 1 0 DC 10; R1 1 2 2; L1 2 3 1; C1 3 0 1", "v(3)", 1, 10 * (1 - 2 * E1)),  # critical damping
        # Loops of C and V, and L in series: the states are not independent.
        ("V1 1 0 DC 10; R1 1 2 1k; C1 2 0 1u; C2 2 0 2u", "v(2)", 3e-3, 10 * (1 - E1)),
        ("V1 1 0 DC 10; C1 1 2 1u; C2 2 0 3u; R1 2 0 1k", "v(2)", 4e-3, 2.5 * E1),
        ("V1 1 0 DC 10; R1 1 2 10; L1 2 3 1m; L2 3 0 3m", "v(3)", 4e-4, 7.5 * E1),
        ("C1 1 0 1u IC=10; R1 1 2 0; C2 2 0 3u", "v(2)", 1, 2.5),  # charge sharing
    ],
)
def test_step_transients(deck: str, probe: str, t: float, value: float) -> None:
    assert solve(deck, probe, "tran", t_s=t) == approx(value)


def test_transient_rejects_what_it_cannot_solve() -> None:
    for deck, kw in (
        ("V1 1 0 DC 5; R1 1 2 1k; D1 2 0 DM", {"t_s": 1}),
        ("V1 1 0 DC 5; R1 1 0 1k; C1 2 3 1u", {"t_s": 1}),
        ("V1 1 0 DC 5; L1 1 2 1u; C1 2 0 1p", {"t_s": 1e3}),  # 1e11 cycles
        ("V1 1 0 DC 5; R1 1 2 1k; C1 2 0 1u", {"t_s": -1}),
        ("V1 1 0 DC 5; R1 1 2 1k; C1 2 0 1u", {}),
        ("V1 1 0 DC 5; R1 1 2 1k; C1 2 0 1u; .ic v(7)=1", {"t_s": 1}),
    ):
        with pytest.raises(MnaError):
            solve(deck, analysis="tran", **kw)


def _diode_node(vth: float, rth: float, i_s: float = 1e-14, nvt: float = 0.02585) -> float:
    """Forward diode across a Thevenin source, by bracketing (the solver uses Newton)."""
    return brentq(lambda v: (vth - v) / rth - i_s * math.expm1(v / nvt), 0, vth, xtol=1e-14)


def test_diode_polarity_and_topology() -> None:
    forward = "V1 1 0 DC 5; R1 1 2 1k; D1 2 0 DM"
    assert solve(forward) == pytest.approx(_diode_node(5, 1e3), abs=1e-7)
    assert solve(forward, "v(1)") == approx(5.0)
    assert solve("V1 1 0 DC 5; R1 1 2 1k; D1 0 2 DM") == pytest.approx(5.0, abs=1e-7)  # reversed: no current
    # 1k over 100 ohm: Vth = 5/11 V behind 90.9 ohm, below the knee
    loaded = solve("V1 1 0 DC 5; R1 1 2 1k; R2 2 0 100; D1 2 0 DM")
    assert loaded == pytest.approx(_diode_node(5 / 11, 1e3 / 11), abs=1e-7)
    model = solve(forward + "; .model DM D(IS=1e-12 N=2)")
    assert model == pytest.approx(_diode_node(5, 1e3, 1e-12, 2 * 0.02585), abs=1e-7)
    # Bridge: two equal drops, i(2 vd + RL i) loop solved by bracketing
    i = brentq(lambda i: 10 - 2 * 0.02585 * math.log1p(i / 1e-14) - 1e3 * i, 0, 10e-3, xtol=1e-16)
    bridge = "V1 1 2 DC 10; D1 1 3; D2 2 3; D3 0 1; D4 0 2; RL 3 0 1k"
    assert solve(bridge, "v(3)") == pytest.approx(1e3 * i, abs=1e-6)
    with pytest.raises(MnaError):
        solve(forward + "; .model DM D(IS=1e-14 BV=3)")


def test_ac() -> None:
    f = 1e3 / (2 * math.pi)  # wRC = 1
    rc = "V1 1 0 DC 5 AC 1; Vcc 3 0 DC 12; R3 3 0 1; R1 1 2 1k; C1 2 0 1u"
    assert solve(rc, "mag(v(2))", "ac", f_hz=f) == approx(math.sqrt(0.5))
    assert solve(rc, "v(2)", "ac", f_hz=f) == approx(math.sqrt(0.5))  # magnitude, not the real part 0.5
    assert solve(rc, "ph(v(2))", "ac", f_hz=f) == approx(-45)
    assert solve(rc, "v(3)", "ac", f_hz=f) == approx(0)  # a DC supply is an AC ground
    assert solve("V1 1 0 AC 1 30; R1 1 2 1k; R2 2 0 1k", "ph(v(2))", "ac", f_hz=f) == approx(30)


def test_thevenin_through_inductor_and_not_through_diode() -> None:
    deck = "V1 1 0 DC 12\nL1 1 2 1m\nR1 2 3 4\nR2 3 0 12"
    out = solve_ee_v2({"solver": "thevenin_dc", "netlist": deck, "port_a": "3"})["result"]
    assert (out["Vth_V"], out["Rth_ohm"]) == (approx(9), approx(3))
    with pytest.raises(ValueError):
        solve_ee_v2({"solver": "thevenin_dc", "netlist": deck + "\nD1 3 0 DM", "port_a": "3"})


GOLDS = sorted((Path(__file__).parents[2] / "eval" / "gold" / "circuits").glob("mna-*"))


@pytest.mark.parametrize("item", GOLDS, ids=lambda p: p.name)
def test_engine_agrees_with_every_circuit_gold(item: Path) -> None:
    """`eval --pack circuits` needs ngspice for most items; this compares the engine with the same golds."""
    expect = json.loads((item / "expect.json").read_text(encoding="utf-8"))
    problem = json.loads((item / "fixtures" / "problem.json").read_text(encoding="utf-8"))
    assert derive(problem, item_root=item)["value"] == pytest.approx(expect["value"], abs=expect["tol"])


@pytest.mark.parametrize("extra", ["E2 2 0 1 0 1.7", "V2 2 0 DC 4", "V2 2 0 DC 5"])
@pytest.mark.parametrize("analysis", ["dc", "ac", "tran"])
def test_two_ideal_sources_on_one_node_are_refused(analysis: str, extra: str) -> None:
    """ngspice calls this a singular matrix. Rounding must not turn it into an answer."""
    cir = f"V1 1 0 DC 5 AC 1\nE1 2 0 1 0 1\n{extra}\nR1 2 3 3.3k\nL1 3 4 20m\nR2 4 0 220\nR3 1 3 1k"
    with pytest.raises(MnaError, match="singular"):
        mna_solve(cir, analysis=analysis, f_hz=50, t_s=1e-3, probe="v(3)")
