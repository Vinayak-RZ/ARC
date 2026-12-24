from __future__ import annotations

import itertools
import random

import numpy as np
import pytest

from electrical_engineer.engines.ee_v2_runner import solve_ee_v2
from electrical_engineer.engines.solvers.electronics import _eval_sop


def _solve(sid: str, **kw):
    return solve_ee_v2({"solver": sid, **kw})


def test_bjt_divider_bias_ic() -> None:
    out = _solve(
        "bjt_divider_bias",
        vcc=12,
        r1=10_000,
        r2=2200,
        rc=1000,
        re=220,
        beta=100,
    )
    assert out["value"] == pytest.approx(6.094e-3, rel=1e-3)
    assert out["result"]["region"] == "active"


def test_opamp_inverting_gain() -> None:
    out = _solve("opamp_config", config="inverting", vin=[1], rf=10_000, r1=1000)
    assert out["value"] == pytest.approx(-10.0, rel=1e-9)


def test_kmap_minimize_literals_and_truth() -> None:
    minterms = [0, 1, 2, 5, 6, 7, 8, 9, 10, 14]
    out = _solve("kmap_minimize", n_vars=4, minterms=minterms)
    assert out["value"] <= 9.0
    sop = out["result"]["sop"]
    mt = set(minterms)
    for m in range(16):
        assign = {chr(65 + i): format(m, "04b")[i] == "1" for i in range(4)}
        assert _eval_sop(sop, assign) == (m in mt)


def _brute_force_literals(n: int, minterms: set[int], dont_cares: set[int]) -> float:
    """Fewest literals over every set of cubes inside minterms | dont_cares, by shortest path on covered sets."""
    cubes = []
    for cube in itertools.product("01-", repeat=n):
        inside = {m for m in range(2**n) if all(c in ("-", b) for c, b in zip(cube, format(m, f"0{n}b")))}
        if inside <= minterms | dont_cares and inside & minterms:
            cubes.append((frozenset(inside & minterms), n - cube.count("-")))
    best = {frozenset(): 0}
    for covered, cost in cubes:
        for have, so_far in list(best.items()):
            union = have | covered
            best[union] = min(best.get(union, 10**9), so_far + cost)
    return best[frozenset(minterms)]


def test_kmap_with_dont_cares_is_minimal() -> None:
    # 000, 011, 101 with x at 010, 100, 111: for example B'C' + A'B + AC (6 literals).
    out = _solve("kmap_minimize", n_vars=3, minterms=[0, 3, 5], dont_cares=[2, 4, 7])
    assert out["value"] == _brute_force_literals(3, {0, 3, 5}, {2, 4, 7}) == 6
    for n, count in ((3, 60), (4, 25)):
        rng = random.Random(n)
        for _ in range(count):
            cells = [rng.choice("01x") for _ in range(2**n)]
            mt = {i for i, c in enumerate(cells) if c == "1"} or {0}
            dc = {i for i, c in enumerate(cells) if c == "x"} - mt
            res = _solve("kmap_minimize", n_vars=n, minterms=sorted(mt), dont_cares=sorted(dc))
            assert res["value"] == _brute_force_literals(n, mt, dc), (n, mt, dc, res["result"]["sop"])
            for m in set(range(2**n)) - dc:
                assign = {chr(65 + i): bit == "1" for i, bit in enumerate(format(m, f"0{n}b"))}
                assert (res["result"]["sop"] == "1" or _eval_sop(res["result"]["sop"], assign)) == (m in mt)


def test_kmap_edges() -> None:
    assert _solve("kmap_minimize", n_vars=2, minterms=[0, 1, 2, 3])["result"]["sop"] == "1"
    assert _solve("kmap_minimize", n_vars=2, minterms=[], dont_cares=[1])["result"]["sop"] == "0"
    with pytest.raises(ValueError):
        _solve("kmap_minimize", n_vars=2, minterms=[0, 5])
    # Odd parity of 6 variables: no two minterms are adjacent, so 32 terms of 6 literals.
    parity = [m for m in range(64) if bin(m).count("1") % 2]
    assert _solve("kmap_minimize", n_vars=6, minterms=parity)["value"] == 192
    rng = random.Random(6)
    _solve("kmap_minimize", n_vars=6, minterms=rng.sample(range(64), 32))  # used to need 2^primes steps


def test_bjt_saturated_and_cut_off() -> None:
    q = {"vcc": 10, "r1": 10e3, "r2": 10e3, "rc": 5e3, "re": 1e3, "beta": 100}
    out = _solve("bjt_divider_bias", **q)["result"]
    assert out["region"] == "saturation"
    # Vth = 5 V, Rth = 5k, VCE = 0.2 V. In kohm and mA: 6 Ib + 1 Ic = 4.3 and 1 Ib + 6 Ic = 9.8.
    ib, ic = np.linalg.solve([[6, 1], [1, 6]], [4.3, 9.8]) * 1e-3
    assert (out["ib_A"], out["ic_A"]) == (pytest.approx(ib), pytest.approx(ic))
    assert ic == pytest.approx(1.557e-3, rel=1e-3) and ic < 100 * ib
    assert out["vce_V"] == pytest.approx(0.2)
    off = _solve("bjt_divider_bias", **{**q, "r1": 100e3, "r2": 1e3})["result"]  # Vth = 0.099 V
    assert (off["region"], off["ic_A"], off["vce_V"]) == ("cutoff", 0, 10)
