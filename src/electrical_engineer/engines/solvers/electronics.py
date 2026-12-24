"""Electronics SolverSpec table."""

from __future__ import annotations

from electrical_engineer.engines.solvers.spec import Param, SolverSpec

_VAR_NAMES = "ABCDEF"


def bjt_divider_bias(
    vcc: float,
    r1: float,
    r2: float,
    rc: float,
    re: float,
    beta: float,
    vbe: float = 0.7,
    vce_sat: float = 0.2,
) -> dict:
    if r1 <= 0 or r2 <= 0 or rc <= 0 or re <= 0 or beta <= 0:
        raise ValueError("resistances and beta must be positive")
    vth = vcc * r2 / (r1 + r2)
    rth = (r1 * r2) / (r1 + r2)
    ib = max(vth - vbe, 0.0) / (rth + (beta + 1) * re)
    ic = beta * ib
    region = "active" if ib > 0 else "cutoff"
    if vcc - ic * rc - (ib + ic) * re < vce_sat:
        # Ic = beta Ib no longer holds; VCE is held at vce_sat, which leaves the base and collector loops:
        #   (Rth + RE) Ib + RE Ic = Vth - VBE,   RE Ib + (RC + RE) Ic = VCC - VCE(sat)
        region = "saturation"
        det = (rth + re) * (rc + re) - re * re
        ib, ic = (
            ((vth - vbe) * (rc + re) - re * (vcc - vce_sat)) / det,
            ((vcc - vce_sat) * (rth + re) - re * (vth - vbe)) / det,
        )
    ie = ib + ic
    vce = vcc - ic * rc - ie * re
    return {
        "ic_A": ic,
        "ib_A": ib,
        "ie_A": ie,
        "vce_V": vce,
        "vth_V": vth,
        "rth_ohm": rth,
        "region": region,
    }


def opamp_config(
    config: str,
    vin: list,
    rf: float = 0.0,
    r1: float = 1.0,
    r2: float = 0.0,
    r3: float = 0.0,
    vsat: float = 15.0,
) -> dict:
    vins = [float(v) for v in vin]
    saturated = False
    if config == "inverting":
        if r1 <= 0:
            raise ValueError("r1 must be positive for inverting amp")
        gain = -rf / r1
        vout = gain * vins[0] if vins else 0.0
    elif config == "noninverting":
        if r1 <= 0:
            raise ValueError("r1 must be positive")
        gain = 1.0 + rf / r1
        vout = gain * vins[0] if vins else 0.0
    elif config == "follower":
        gain = 1.0
        vout = vins[0] if vins else 0.0
    elif config == "summing":
        gains = []
        resistors = [r1, r2, r3][: len(vins)]
        for ri in resistors:
            if ri <= 0:
                raise ValueError("summation resistors must be positive")
            gains.append(-rf / ri)
        vout = sum(g * v for g, v in zip(gains, vins))
        gain = gains[0] if gains else 0.0
    elif config == "difference":
        if r1 <= 0 or r2 <= 0 or r3 <= 0 or rf <= 0:
            raise ValueError("difference amp resistors must be positive")
        ratio = rf / r1
        if abs(r3 / r2 - ratio) > 1e-6:
            raise ValueError("difference amp needs R3/R2 = Rf/R1")
        if len(vins) < 2:
            vins = vins + [0.0]
        gain = ratio
        vout = ratio * (vins[1] - vins[0])
    else:
        raise ValueError(f"config must be inverting, noninverting, follower, summing, difference; got {config!r}")
    if vout > vsat:
        vout = vsat
        saturated = True
    elif vout < -vsat:
        vout = -vsat
        saturated = True
    return {"gain": gain, "vout_V": vout, "saturated": saturated, "config": config}


def _term_literals(term: str) -> list[tuple[str, bool]]:
    out: list[tuple[str, bool]] = []
    i = 0
    while i < len(term):
        ch = term[i]
        if ch.isalpha():
            neg = i + 1 < len(term) and term[i + 1] == "'"
            out.append((ch, not neg))
            i += 2 if neg else 1
        else:
            i += 1
    return out


def _sop_literal_count(sop: str) -> int:
    terms = [t.strip() for t in sop.replace(" ", "").split("+") if t.strip()]
    return sum(len(_term_literals(t)) for t in terms)


def _eval_sop(sop: str, assign: dict[str, bool]) -> bool:
    for term in [t.strip() for t in sop.replace(" ", "").split("+") if t.strip()]:
        ok = True
        for var, val in _term_literals(term):
            if assign.get(var, False) != val:
                ok = False
                break
        if ok:
            return True
    return False


def _combine_one_bit(a: str, b: str) -> str | None:
    if len(a) != len(b):
        return None
    diff = sum(1 for x, y in zip(a, b) if x != y)
    if diff != 1:
        return None
    out = []
    for x, y in zip(a, b):
        out.append("-" if x != y else x)
    return "".join(out)


def _qm_prime_implicants(n_vars: int, minterms: set[int]) -> set[str]:
    groups: dict[int, list[tuple[str, set[int]]]] = {}
    for m in minterms:
        bits = format(m, f"0{n_vars}b")
        groups.setdefault(bits.count("1"), []).append((bits, {m}))
    primes: set[str] = set()
    while groups:
        marked: set[tuple[str, frozenset[int]]] = set()
        new_groups: dict[int, list[tuple[str, set[int]]]] = {}
        for ones in sorted(groups):
            for bits_a, set_a in groups[ones]:
                for bits_b, set_b in groups.get(ones + 1, []):
                    combined = _combine_one_bit(bits_a, bits_b)
                    if combined is None:
                        continue
                    marked.add((bits_a, frozenset(set_a)))
                    marked.add((bits_b, frozenset(set_b)))
                    key = combined.count("1") + combined.count("-")
                    new_groups.setdefault(key, []).append((combined, set_a | set_b))
        for g in groups.values():
            for bits, mset in g:
                if (bits, frozenset(mset)) not in marked:
                    primes.add(bits)
        if not new_groups:
            break
        merged: dict[str, set[int]] = {}
        for g in new_groups.values():
            for bits, mset in g:
                merged.setdefault(bits, set()).update(mset)
        groups = {}
        for bits, mset in merged.items():
            groups.setdefault(bits.count("1") + bits.count("-"), []).append((bits, mset))
    return primes


def _bits_to_term(bits: str) -> str:
    out = []
    for i, ch in enumerate(bits):
        if ch == "-":
            continue
        var = _VAR_NAMES[i]
        out.append(var if ch == "1" else f"{var}'")
    return "".join(out) or "1"


def _covers(implicant: str, minterm: int, n_vars: int) -> bool:
    bits = format(minterm, f"0{n_vars}b")
    for ib, mb in zip(implicant, bits):
        if ib == "-":
            continue
        if ib != mb:
            return False
    return True


def _minimum_cover(primes: list[str], minterms: list[int], n_vars: int) -> list[str]:
    """Fewest literals, then fewest terms, such that every minterm is covered (exact integer program)."""
    import numpy as np
    from scipy.optimize import Bounds, LinearConstraint, milp

    covers = np.array([[_covers(p, m, n_vars) for p in primes] for m in minterms], dtype=float)
    cost = [(len(primes) + 1) * (n_vars - p.count("-")) + 1 for p in primes]
    res = milp(
        cost,
        constraints=LinearConstraint(covers, lb=1),
        integrality=np.ones(len(primes)),
        bounds=Bounds(0, 1),
        options={"mip_rel_gap": 0},
    )
    if not res.success:
        raise ValueError(f"no minimal cover found: {res.message}")
    return [p for p, x in zip(primes, res.x) if x > 0.5]


def kmap_minimize(n_vars: float, minterms: list, dont_cares: list | None = None) -> dict:
    n_vars = int(n_vars)
    if not 2 <= n_vars <= 6:
        raise ValueError("n_vars must be between 2 and 6")
    dc = {int(x) for x in (dont_cares or [])}
    mt = {int(x) for x in minterms}
    if any(not 0 <= m < 2**n_vars for m in mt | dc):
        raise ValueError(f"minterms and don't-cares must be between 0 and {2**n_vars - 1}")
    if not mt:
        return {"literal_count": 0.0, "sop": "0", "n_terms": 0, "prime_implicants": []}
    primes = [p for p in sorted(_qm_prime_implicants(n_vars, mt | dc)) if any(_covers(p, m, n_vars) for m in mt)]
    candidate = _minimum_cover(primes, sorted(mt), n_vars)
    selected = sorted(candidate)
    terms = [_bits_to_term(p) for p in dict.fromkeys(selected)]
    sop = " + ".join(terms)
    return {
        "literal_count": float(_sop_literal_count(sop)),
        "sop": sop,
        "n_terms": len(terms),
        "prime_implicants": terms,
    }


SPECS: dict[str, SolverSpec] = {
    "bjt_divider_bias": SolverSpec(
        fn=bjt_divider_bias,
        params=(
            Param("vcc"),
            Param("r1"),
            Param("r2"),
            Param("rc"),
            Param("re"),
            Param("beta"),
            Param("vbe", default=0.7),
            Param("vce_sat", default=0.2),
        ),
        value_key="ic_A",
        unit="A",
    ),
    "opamp_config": SolverSpec(
        fn=opamp_config,
        params=(
            Param("config", kind="str", choices=("inverting", "noninverting", "follower", "summing", "difference")),
            Param("vin", kind="list"),
            Param("rf", default=0.0),
            Param("r1", default=1.0),
            Param("r2", default=0.0),
            Param("r3", default=0.0),
            Param("vsat", default=15.0),
        ),
        value_key="gain",
        unit="1",
    ),
    "kmap_minimize": SolverSpec(
        fn=kmap_minimize,
        params=(
            Param("n_vars"),
            Param("minterms", kind="list"),
            Param("dont_cares", kind="list", default=[]),
        ),
        value_key="literal_count",
        unit="1",
    ),
}