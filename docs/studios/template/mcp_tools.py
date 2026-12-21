"""Template for a new studio's MCP surface. Copy into ``src/electrical_engineer/<id>_studio/mcp_tools.py``.

This file is not registered and does not ship. ``tests/unit/test_studio_registry_contract.py`` loads
it and checks it against the same contract as the real studios, so the template can't drift.

Replace ``example`` with your studio id, keep the shape:

1. ``TOOL_DEFS``: one dict per tool, every name starting with your prefix, every ``inputSchema`` an
   object whose ``required`` keys are declared in ``properties``.
2. ``handle_tool(name, args)``: return a plain dict. Report a bad request as
   ``{"ok": False, "error": "<what to fix>"}``; the registry adds ``waits`` and ``ok`` when you leave
   them out, and turns a raised ``KeyError`` / ``ValueError`` into an error result. Raise your own
   ``ValueError`` subclass for bad input rather than returning half a result.
3. ``STUDIO = StudioSpec(...)`` at the bottom, then add the module path to
   ``studio_kernel.registry.STUDIO_MODULES``.

Keep the maths out of this file: put it in ``compute.py`` (or ``simulate.py``) so the CLI, the HTTP
routes and the tests call the same function the MCP tool does.
"""

from __future__ import annotations

import math
from typing import Any

from electrical_engineer.studio_kernel.registry import StudioSpec

PREFIX = "example_studio_"


class ExampleStudioError(ValueError):
    """A value the studio can't take, with a message a student or agent can act on."""


def compute(r_ohm: float, c_farad: float) -> dict[str, Any]:
    """The studio's model. In a real studio this lives in its own module."""
    if r_ohm <= 0 or c_farad <= 0:
        raise ExampleStudioError("r_ohm and c_farad must be > 0")
    tau = r_ohm * c_farad
    return {"tau_s": tau, "fc_hz": 1.0 / (2 * math.pi * tau), "unchecked": False}


TOOL_DEFS: list[dict[str, Any]] = [
    {
        "name": PREFIX + "compute",
        "description": "Time constant and cutoff of a first-order RC section. Returns numbers; never waits.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "r_ohm": {"type": "number", "description": "resistance in ohms (> 0)"},
                "c_farad": {"type": "number", "description": "capacitance in farads (> 0)"},
            },
            "required": ["r_ohm", "c_farad"],
        },
    },
]


def handle_tool(name: str, args: dict[str, Any]) -> dict[str, Any]:
    if name == PREFIX + "compute":
        try:
            return compute(float(args["r_ohm"]), float(args["c_farad"]))
        except ExampleStudioError as exc:
            return {"ok": False, "error": str(exc)}
    return {"ok": False, "error": f"unknown tool {name}"}


STUDIO = StudioSpec(
    id="example",
    title="Example Studio",
    tool_prefix=PREFIX,
    state="stateless",
    tools=tuple(TOOL_DEFS),
    handle=handle_tool,
    ui_tab=None,
    summary="Template: one stateless tool. Copy, rename, replace the model.",
)
