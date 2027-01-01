"""Load flow of a small network, two ways. Everything is per unit.

Bus 0 is the supply, held at 1.0 at angle 0. ``lines`` is ``[(a, b, z), ...]`` (closed lines only),
``load[i]`` the complex power taken at bus i (negative real part: generation) and ``cap[i]`` the
susceptance of a capacitor there (its Mvar at voltage 1.0), so its output follows the voltage squared.

``newton`` works on the bus admittance matrix. ``sweep`` walks a tree of lines and closes each loop
with a correcting current. They share no code, so one checks the other. Each returns
``(voltage per bus, current per line from a to b)`` with None for parts cut off from the supply,
or None when it finds no solution (the voltage collapses).
"""

from __future__ import annotations

from typing import Any

Lines = list[tuple[int, int, complex]]
Solution = tuple[list[complex | None], list[complex | None]]


def reached(n: int, lines: Lines) -> set[int]:
    """The buses connected to the supply."""
    seen = {0}
    for _ in range(n):
        seen |= {v for a, b, _ in lines for u, v in ((a, b), (b, a)) if u in seen}
    return seen


# --- method 1: Newton on the admittance matrix ----------------------------------------------


def _system(n: int, lines: Lines, cap: list[float]) -> tuple[Any, list[int], Any] | None:
    """(admittance matrix, the buses to solve for, voltages with no load)."""
    import numpy as np  # loaded when first used: the MCP server starts without it

    y_bus = np.zeros((n, n), complex)
    for a, b, z in lines:
        y = 1 / z
        y_bus[a, a] += y
        y_bus[b, b] += y
        y_bus[a, b] -= y
        y_bus[b, a] -= y
    for i in range(n):
        y_bus[i, i] += 1j * cap[i]
    pq = sorted(reached(n, lines) - {0})
    v = np.ones(n, complex)
    if pq:
        try:
            v[pq] = np.linalg.solve(y_bus[np.ix_(pq, pq)], -y_bus[pq, 0])
        except np.linalg.LinAlgError:
            return None
    return y_bus, pq, v


def _newton_step(y_bus: Any, pq: list[int], load: Any, start: Any) -> Any:
    """Solve from ``start``. None unless the answer is close to it and on the same (upper) branch."""
    import numpy as np

    v, m, rows = start.copy(), len(pq), np.ix_(pq, pq)
    for _ in range(20):
        current = y_bus @ v
        mismatch = (v * np.conj(current) + load)[pq]
        unit = np.diag(v / np.abs(v))
        d_angle = 1j * np.diag(v) @ np.conj(np.diag(current) - y_bus @ np.diag(v))
        d_size = np.diag(v) @ np.conj(y_bus @ unit) + np.conj(np.diag(current)) @ unit
        jac = np.block([[d_angle.real[rows], d_size.real[rows]], [d_angle.imag[rows], d_size.imag[rows]]])
        try:
            dx = np.linalg.solve(jac, -np.r_[mismatch.real, mismatch.imag])
        except np.linalg.LinAlgError:
            return None
        angle, size = np.angle(v), np.abs(v)
        angle[pq] += dx[:m]
        size[pq] += dx[m:]
        if not np.isfinite(dx).all() or (size[pq] <= 0).any():
            return None
        v = size * np.exp(1j * angle)
        if np.max(np.abs(v - start)) > 0.1:
            return None  # too far in one go: it could land on the low-voltage solution
        worst = np.max(np.abs(mismatch))
        if worst < 1e-11 or (worst < 1e-6 and np.max(np.abs(dx)) < 1e-9):  # short lines round coarsely
            # The determinant is positive with no load and crosses zero at the point of collapse.
            return v if np.linalg.slogdet(jac)[0] > 0 else None
    return None


def _climb(y_bus: Any, pq: list[int], fixed: Any, growing: Any, v: Any, k: float, end: float, step: float) -> tuple[float, Any]:
    """Raise k in ``load = fixed + k * growing`` towards ``end``; return the last k that solves, with its voltages."""
    while k < end:
        h = min(step, end - k)
        w = _newton_step(y_bus, pq, fixed + (k + h) * growing, v)
        if w is None:
            step = h / 2
            if step < 1e-5 * max(1.0, k):
                break
        else:
            k, v, step = k + h, w, h * 2
    return k, v


def newton(n: int, lines: Lines, load: list[complex], cap: list[float]) -> Solution | None:
    """The main method. The load is put on gradually from none, so the answer is the working one."""
    import numpy as np

    system = _system(n, lines, cap)
    if system is None:
        return None
    y_bus, pq, v = system
    if pq:
        k, v = _climb(y_bus, pq, np.zeros(n, complex), np.array(load, complex), v, 0.0, 1.0, 1.0)
        if k < 1.0:
            return None
    lit = {0, *pq}
    volts = [complex(v[i]) if i in lit else None for i in range(n)]
    flows = [(volts[a] - volts[b]) / z if a in lit else None for a, b, z in lines]
    return volts, flows


def newton_limit(
    n: int, lines: Lines, fixed: list[complex], growing: list[complex], cap: list[float], end: float = 1e6
) -> float | None:
    """How many times ``growing`` can be applied (on top of ``fixed``) before the voltage collapses.

    None when there is no solution even without it. ``end`` means no collapse was found up to there.
    """
    import numpy as np

    system = _system(n, lines, cap)
    if system is None:
        return None
    y_bus, pq, v = system
    zero, base = np.zeros(n, complex), np.array(fixed, complex)
    if pq:
        k, v = _climb(y_bus, pq, zero, base, v, 0.0, 1.0, 1.0)  # first put on the fixed part
        if k < 1.0:
            return None
    return _climb(y_bus, pq, base, np.array(growing, complex), v, 0.0, end, 0.5)[0]


# --- method 2: sweep along a tree, loops closed by correcting currents ------------------------


def sweep(n: int, lines: Lines, load: list[complex], cap: list[float], tries: int = 5000) -> Solution | None:
    """The second method: currents added up from the far ends, voltages dropped from the supply."""
    import numpy as np

    parent: dict[int, tuple[int, int]] = {}  # bus -> (bus towards the supply, line)
    order = [0]
    for q in order:  # grows while it is walked
        for k, (a, b, _) in enumerate(lines):
            for u, w in ((a, b), (b, a)):
                if u == q and w != 0 and w not in parent:
                    parent[w] = (u, k)
                    order.append(w)
    in_tree = {k for _, k in parent.values()}
    links = [k for k, (a, _, _) in enumerate(lines) if k not in in_tree and (a == 0 or a in parent)]

    # Loop matrix: the impedance each correcting current shares with the others.
    loops = np.zeros((len(links), n))
    for row, k in enumerate(links):
        for end, sign in ((lines[k][0], 1), (lines[k][1], -1)):
            while end:
                loops[row, end] += sign
                end = parent[end][0]
    z_tree = np.array([lines[parent[i][1]][2] if i in parent else 0 for i in range(n)], complex)
    z_loop = loops @ np.diag(z_tree) @ loops.T + np.diag([lines[k][2] for k in links])

    def settle(step: float) -> tuple[list[complex], list[complex], list[complex]] | None:
        """(voltages, current into each bus, loop currents), moving ``step`` of the way each time."""
        v, extra = [1 + 0j] * n, [0j] * len(links)
        for _ in range(tries):
            into = [(load[i] / v[i]).conjugate() + 1j * cap[i] * v[i] if i in parent else 0j for i in range(n)]
            for k, x in zip(links, extra):
                into[lines[k][0]] += x
                into[lines[k][1]] -= x
            for i in reversed(order[1:]):
                into[parent[i][0]] += into[i]
            new = [1 + 0j] * n
            for i in order[1:]:
                new[i] = new[parent[i][0]] - lines[parent[i][1]][2] * into[i]
            gaps = [new[lines[k][0]] - new[lines[k][1]] - lines[k][2] * x for k, x in zip(links, extra)]
            if links:
                try:
                    extra = [complex(x) for x in np.array(extra) + np.linalg.solve(z_loop, gaps)]
                except np.linalg.LinAlgError:
                    return None
            if not all(abs(q.real) + abs(q.imag) < 1e6 for q in (*new, *extra)):
                return None  # running away (also catches nan)
            error = max([abs(p - q) for p, q in zip(v, new)] + [abs(g) for g in gaps])
            v = [q + step * (p - q) for p, q in zip(new, v)] if step < 1 else new
            if min(map(abs, v)) < 1e-3:
                return None
            if error < 1e-12:
                return v, into, extra
        return None

    # Full steps first; half steps when those swing to and fro. Neither can settle on the low-voltage solution.
    found = settle(1.0) or settle(0.5)
    if found is None:
        return None
    v, into, extra = found

    flows: list[complex | None] = [None] * len(lines)
    for i, (up, k) in parent.items():
        flows[k] = into[i] if lines[k][0] == up else -into[i]
    for k, x in zip(links, extra):
        flows[k] = x
    return [v[i] if i == 0 or i in parent else None for i in range(n)], flows
