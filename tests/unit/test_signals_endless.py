"""Signals that never end: right numbers or a plain reason, never a cut window marked Verified.

Expected values are worked by hand (the comment beside each says how).
"""

from __future__ import annotations

import math

import pytest

from electrical_engineer.engines.ee_v2_runner import solve_ee_v2
from electrical_engineer.signals_studio import compute, exact
from electrical_engineer.signals_studio.schema import DEFAULTS, EXAMPLES


def ro(view: str, **params):
    return {r["id"]: r for r in compute.readouts(view, {**DEFAULTS[view], **params})}


def verified(r, want, rel=5e-3):
    assert r["status"] == "verified", r
    assert r["value"] == pytest.approx(want, rel=rel, abs=1e-9)


def refused(r, words, text="—"):
    assert r["status"] == "unchecked" and r["value"] is None and r["text"] == text, r
    assert words in r["reason"]


def test_step_into_a_first_order_lag_long_after_it_settled():
    # y = 1 − e^(−t), so y(25) = 1; |X| = |1/(jω)| = 1/0.5; |H| = 1/√1.25
    r = ro("lti", x="u(t)", hs="1/(s+1)", t=25.0, w=0.5)
    verified(r["y"], 1.0)
    verified(r["xw"], 2.0)
    verified(r["hw"], 1 / math.sqrt(1.25))
    verified(r["yw"], 2 / math.sqrt(1.25))


@pytest.mark.parametrize("t", [10.0, 30.0, 100.0])
def test_step_into_an_integrator_is_a_ramp(t):
    r = ro("lti", x="u(t)", hs="1/s", t=t, w=1.0)
    verified(r["y"], t)
    assert r["y"]["label"] == f"y({t:g})"  # the time asked for, not the end of a window


def test_a_step_through_a_typed_step_response_and_a_delayed_step():
    r = ro("lti", system="h", x="u(t)", h="u(t)", t=25.0, w=1.0)
    verified(r["y"], 25.0)
    verified(r["xw"], 1.0)
    verified(r["yw"], 1.0)
    assert r["dc"]["value"] is None and "never dies out" in r["dc"]["reason"]
    # y = 100(1 − e^(−0.01·37)); a delay leaves |X| = 1/ω alone
    d = ro("lti", x="u(t-1)", hs="1/(s+0.01)", t=38.0, w=0.3)
    verified(d["y"], 100 * (1 - math.exp(-0.37)))
    verified(d["xw"], 1 / 0.3)


def test_a_slowly_dying_impulse_response_is_not_cut_at_20_s():
    # |H| = 1/√(0.02² + 0.05²), ∫h = 1/0.02
    r = ro("lti", system="h", x="u(t)-u(t-1)", h="exp(-0.02t)*u(t)", t=30.0, w=0.05)
    verified(r["hw"], 1 / math.hypot(0.02, 0.05))
    verified(r["y"], 50 * (math.exp(-0.02 * 29) - math.exp(-0.02 * 30)))
    assert r["dc"]["value"] == pytest.approx(50)


def test_an_input_that_was_always_on_gives_the_steady_state():
    # cos t through 1/(s+1): (cos t + sin t)/2
    r = ro("lti", x="cos(t)", hs="1/(s+1)", t=5.0, w=2.0)
    verified(r["y"], (math.cos(5) + math.sin(5)) / 2)


def test_the_default_discrete_step():
    # |X| = 1/|1 − e^(−jπ/4)| = 1.3066, |H| = 1/|1 − 0.5e^(−jπ/4)|
    r = ro("lti", system="diff")
    x = 1 / (2 * math.sin(math.pi / 8))
    h = 1 / math.sqrt(1.25 - math.cos(math.pi / 4))
    verified(r["xw"], x, rel=1e-6)
    verified(r["yw"], x * h, rel=1e-6)
    verified(r["y"], 1.875)


def test_a_sequence_that_ends_after_the_last_sample_drawn():
    # 50 ones, 31 of them drawn: |X| = |sin(25Ω)/sin(Ω/2)|
    r = ro("lti", system="diff", xn="u(n)-u(n-50)", omega=0.1, n1=30)
    verified(r["xw"], abs(math.sin(2.5) / math.sin(0.05)), rel=1e-6)


def test_signals_that_do_end_stay_verified():
    # A 2 s pulse: y(1) = 1 − 1/e, |X(j1)| = 2·sin(1)
    r = ro("lti", x="u(t)-u(t-2)", hs="1/(s+1)", t=1.0, w=1.0)
    verified(r["y"], 1 - math.exp(-1))
    verified(r["xw"], 2 * math.sin(1))
    # An RC (τ = 0.1 s) and the same pulse: peak 1 − e^(−20); ∫y² = 2 − 2τ(1 − e^(−20)) + τ/2·(...) + τ/2
    f = ro("filters", design="rc", by="parts", R_ohm=1000.0, C_farad=1e-4, input="u(t)-u(t-2)")
    verified(f["ypk"], 1.0, rel=1e-6)
    verified(f["ey"], 2 - 0.2 + 0.05 + 0.05, rel=1e-6)


@pytest.mark.parametrize(
    ("params", "rid", "words"),
    [
        ({"x": "u(t)", "w": 0.0}, "xw", "impulse here"),  # the step's spectrum has π·δ(ω)
        ({"x": "exp(t)*u(t)"}, "xw", "grows without limit"),
        ({"x": "sinc(t)"}, "xw", "never ends"),
        ({"x": "u(t)", "hs": "1/(s-1)"}, "yw", "unstable"),
        ({"x": "u(t)", "hs": "1/(s^2+1)", "w": 1.0}, "hw", "pole at exactly this frequency"),
        ({"x": "cos(t)", "hs": "1/s"}, "y", "endless stretch of the past"),
        ({"system": "diff", "xn": "cos(pi*n/4)"}, "y", "before n = −5"),
        ({"system": "diff", "xn": "u(n)/(n+1)"}, "xw", "never ends"),
        ({"system": "diff", "xn": "u(n)", "omega": 0.0}, "xw", "impulse here"),
    ],
)
def test_refusals_say_why(params, rid, words):
    refused(ro("lti", **params)[rid], words)


def test_the_output_energy_of_an_endless_tone_is_infinite():
    r = ro("filters", **EXAMPLES["filters"]["rlc_bandpass_q5"]["params"])
    refused(r["ey"], "This signal never ends, so its energy is infinite.", text="∞")
    verified(r["ypk"], 1.0, rel=1e-3)  # |H(f₀)| = 1, so the tone comes out at its full size


def test_filter_outputs_over_all_time():
    # Step into a high-pass RLC (R 10, L 1, C 0.01: critically ω₀ = 10, Q = 1): y(0⁺) = 1 and
    # y = e^(−5t)(cos βt − (5/β) sin βt), β = √75, so ∫y² = 1/(2·10) by Parseval
    hp = ro("filters", **EXAMPLES["filters"]["rlc_highpass_parts"]["params"])
    verified(hp["ypk"], 1.0, rel=1e-3)
    verified(hp["ey"], 0.05, rel=1e-3)
    # e^(−0.05t)u(t) through an RC with p = 2π: y = p/(p − a)·(e^(−at) − e^(−pt))
    a, p = 0.05, 2 * math.pi
    slow = ro("filters", design="rc", input="exp(-0.05t)*u(t)")
    verified(slow["ey"], (p / (p - a)) ** 2 * (1 / (2 * a) - 2 / (a + p) + 1 / (2 * p)), rel=1e-3)
    ramp = ro("filters", design="rc", input="t*u(t)")
    refused(ramp["ypk"], "grows without limit", text="∞")
    refused(ramp["ey"], "infinite", text="∞")
    ideal = ro("filters", input="u(t)")
    refused(ideal["ey"], "infinite", text="∞")


def test_a_high_q_filter_rings_on_past_the_plot():
    # A short kick: ∫y² of a Q = 50 band-pass is mostly ringing. Parseval: ∫y² = ∫|X|²|H|² df, by hand
    # for a pulse of 2 s at f₀ = 3.25 Hz from the exact poles; checked here against scipy's own integral.
    from scipy import integrate

    f0, Q = 3.25, 50.0

    def density(f: float) -> float:
        X = 2 * math.sin(2 * math.pi * f) / (2 * math.pi * f) if f else 2.0
        return X * X / (1 + (Q * (f / f0 - f0 / f)) ** 2) if f else 0.0

    want = 2 * sum(integrate.quad(density, k / 4, (k + 1) / 4, limit=200)[0] for k in range(400))
    r = ro("filters", design="rlc", type="bandpass", f0=f0, Q=Q, input="u(t)-u(t-2)")
    verified(r["ey"], want, rel=2e-3)


def test_the_solver_finds_the_signal_itself_and_catches_a_cut_one():
    """The old answers were cut at 20 s. The solver, given no window, must not agree with them."""
    from electrical_engineer.signals_studio.check import check_signal

    step = {"x_expr": "u(t)", "num": [1], "den": [1, 1]}
    cut = {"solver": "lti_response_at", "rel_tol": 5e-3}
    assert check_signal({**cut, "key": "y_t", "value": 0.005845, "params": {**step, "part": "y", "t_eval": 25}})["status"] == "unchecked"
    assert check_signal({**cut, "key": "X_mag", "value": 3.835, "params": {**step, "part": "X", "w": 0.5}})["status"] == "unchecked"
    assert check_signal({"solver": "dtft_at", "value": 1.0, "params": {"expr": "u(n)", "omega": math.pi / 4}})["status"] == "unchecked"
    with pytest.raises(ValueError):
        solve_ee_v2({"solver": "lti_response_at", "part": "X", "x_expr": "exp(t)*u(t)", "w": 1})


def test_pieces_read_the_formula_between_its_breakpoints():
    assert [(a, b) for a, b, _ in exact.pieces("rect(t/4)")] == [(-math.inf, -2), (-2, 2), (2, math.inf)]
    assert exact.pieces("sinc(t)") is None and exact.pieces("u(sin(t))") is None
    # tri(t) ↔ sinc²(f)
    X = exact.transform(exact.pieces("tri(t)"), 1.0)
    assert abs(X) == pytest.approx((math.sin(0.5) / 0.5) ** 2)


@pytest.mark.parametrize("view", ["lti", "filters"])
def test_no_shipped_example_is_cut(view):
    """A verified number does not move when the drawn window does: x is delayed by 7 s."""
    for name, ex in EXAMPLES[view].items():
        if ex["params"].get("system") == "diff" or ex["params"].get("design") == "ideal":
            continue
        key = "x" if view == "lti" else "input"
        late = {**ex["params"], key: ex["params"][key].replace("t", "(t-7)")} if "rect" not in ex["params"][key] and "sin" not in ex["params"][key] else None
        if late is None:
            continue
        if view == "lti":
            late["t"] = ex["params"]["t"] + 7
        a, b = ro(view, **ex["params"]), ro(view, **late)
        for rid in ("y", "xw", "yw", "ypk", "ey"):
            if rid in a:
                assert b[rid]["status"] == a[rid]["status"], (name, rid, a[rid], b[rid])
                if a[rid]["value"] is not None:
                    assert b[rid]["value"] == pytest.approx(a[rid]["value"], rel=5e-3), (name, rid)


def test_an_estimated_band_edge_is_not_verified():
    # e^(−|t|) has no band edge; its 99 % bandwidth is a numerical estimate, so what it folds to is one too.
    r = ro("sampling", mode="typed", expr="exp(-abs(t))", fs=4.0)
    assert r["alias"]["status"] == "unchecked" and "estimate" in r["alias"]["reason"]
    verified(ro("sampling", mode="typed", expr="sinc(4t)", fs=3.0)["alias"], 1.0)  # B = 2 Hz at 3 Hz
