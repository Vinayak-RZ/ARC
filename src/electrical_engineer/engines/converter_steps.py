"""Ideal DC-DC converters followed through one switching period, as a second method for the formulas.

Inductor current and capacitor voltage move together here. The formulas instead take the output as
steady within a period, so the two part company when the capacitor is small.
"""

from __future__ import annotations

from typing import Any

import numpy as np

STEPS = 200  # in one period


def _advance(a: list[list[float]], h: float) -> np.ndarray:
    """exp(a h): one exact step of a linear circuit. ``h`` is a small part of a period."""
    m, term, out = np.array(a) * h, np.eye(3), np.eye(3)
    squarings = max(0, int(np.ceil(np.log2(max(np.abs(m).sum(axis=1).max(), 1e-12)))) + 1)
    m = m / 2**squarings
    for k in range(1, 12):
        term = term @ m / k
        out = out + term
    for _ in range(squarings):
        out = out @ out
    return out


def _period(topology: str, start: np.ndarray, vin: float, d: float, l_h: float, c_f: float, fs: float, r: float) -> np.ndarray:
    """Rows of inductor current, output size and time step, from ``start`` = (current, output size)."""
    leak = -1.0 / (r * c_f)
    fed = [1 / c_f, leak, 0.0]
    alone = [0.0, leak, 0.0]
    closed = [[0, -1 / l_h, vin / l_h], fed, [0, 0, 0]] if topology == "buck" else [[0, 0, vin / l_h], alone, [0, 0, 0]]
    opened = [[0, -1 / l_h, vin / l_h if topology == "boost" else 0.0], fed, [0, 0, 0]]
    empty = [[0, 0, 0], alone, [0, 0, 0]]
    n_on = max(10, round(STEPS * d))
    n_off = max(10, STEPS - n_on)
    h_on, h_off = d / fs / n_on, (1 - d) / fs / n_off
    on, off, idle = _advance(closed, h_on), _advance(opened, h_off), _advance(empty, h_off)
    s = np.array([start[0], start[1], 1.0])
    rows = [(s[0], s[1], 0.0)]
    for _ in range(n_on):
        s = on @ s
        rows.append((s[0], s[1], h_on))
    stopped = False
    for _ in range(n_off):
        if stopped:
            s = idle @ s
        else:
            after = off @ s
            if after[0] <= 0:  # the diode turns off inside this step, where the current reaches zero
                share = s[0] / (s[0] - after[0]) if s[0] > after[0] else 0.0
                after = _advance(opened, share * h_off) @ s
                after[0] = 0.0
                after = _advance(empty, (1 - share) * h_off) @ after
                stopped = True
            s = after
        rows.append((s[0], s[1], h_off))
    return np.array(rows)


def steady_state(topology: str, *, vin: float, duty: float, l_h: float, c_f: float, fs_hz: float, r_ohm: float, guess: tuple[float, float]) -> dict[str, Any] | None:
    """Average output and both ripples once every period repeats the last; None when none is found."""
    args = (vin, duty, l_h, c_f, fs_hz, r_ohm)
    x = np.maximum(np.array(guess, dtype=float), 0.0)

    def change(z: np.ndarray) -> np.ndarray:
        return _period(topology, z, *args)[-1, :2] - z

    for _ in range(40):  # Newton on "the period ends where it began"
        miss = change(x)
        if not np.isfinite(miss).all():
            return None
        if np.abs(miss).max() < 1e-9 * (1 + np.abs(x).max()):
            break
        nudge = 1e-5 * (np.abs(x) + 1e-2)
        slope = np.column_stack([(change(x + np.eye(2)[k] * nudge[k]) - miss) / nudge[k] for k in (0, 1)])
        try:
            x = np.maximum(x - np.linalg.solve(slope, miss), 0.0)
        except np.linalg.LinAlgError:
            return None
    else:
        return None
    i, v, h = _period(topology, x, *args).T
    mean = float(((v[1:] + v[:-1]) / 2 * h[1:]).sum() * fs_hz)
    return {"vo_v": mean, "delta_il_a": float(i.max() - i.min()), "delta_vo_v": float(v.max() - v.min()), "ccm": bool(i.min() > 1e-9)}
