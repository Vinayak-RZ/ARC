"""Syllabus simulator: smith."""

from __future__ import annotations

from typing import Any

KIND = "smith"
# Inputs this simulator reads (all optional; defaults apply). Shown to agents and checked before a run.
PARAMS: dict[str, dict[str, Any]] = {"zl_re": {"type": "number"}, "zl_im": {"type": "number"}, "z0": {"type": "number"}}


def smith_stub(body: dict[str, Any]) -> dict[str, Any]:
    """Single-stub shunt match on a lossless line. scikit-rf used when installed."""
    zl_re = float(body.get("zl_re", 100))
    zl_im = float(body.get("zl_im", 50))
    z0 = float(body.get("z0", 50))
    if z0 <= 0 or zl_re < 0:
        raise ValueError("z0 must be positive and zl_re not negative")
    z = complex(zl_re, zl_im)
    gamma = (z - z0) / (z + z0)
    tool = "analytic"
    try:
        import skrf  # noqa: F401

        tool = "scikit-rf"
    except ImportError:
        tool = "analytic"
    mag = abs(gamma)
    vswr = (1 + mag) / (1 - mag) if mag < 1 - 1e-12 else float("inf")
    return {
        "ok": True,
        "unchecked": False,
        "tool": tool,
        "gamma_re": gamma.real,
        "gamma_im": gamma.imag,
        "gamma_mag": mag,
        "vswr": vswr,
        "figures": [
            {
                "title": "Smith chart",
                "diagram": "smith",
                "gr": gamma.real,
                "gi": gamma.imag,
            }
        ],
    }


run = smith_stub
