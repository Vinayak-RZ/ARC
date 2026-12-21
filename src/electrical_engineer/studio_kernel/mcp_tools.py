"""MCP: syllabus studio simulate."""

from __future__ import annotations

from typing import Any

from electrical_engineer.studio_kernel import syllabus
from electrical_engineer.studio_kernel.registry import StudioSpec

TOOL_DEFS: list[dict[str, Any]] = [
    {
        "name": "syllabus_simulate",
        "description": "Simulate a syllabus studio (" + ", ".join(syllabus.SIMULATORS) + ").",
        "inputSchema": {
            "type": "object",
            "properties": {
                "studio": {"type": "string", "enum": list(syllabus.SIMULATORS)},
                "params": {"type": "object"},
            },
            "required": ["studio"],
        },
    }
]

_FNS = syllabus.SIMULATORS


def handle_tool(name: str, args: dict[str, Any]) -> dict[str, Any]:
    if name != "syllabus_simulate":
        return {"ok": False, "error": "unknown tool"}
    fn = _FNS.get(str(args.get("studio") or ""))
    if fn is None:
        return {"ok": False, "error": "unknown studio"}
    try:
        return fn(dict(args.get("params") or {}))
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}


STUDIO = StudioSpec(
    id="syllabus",
    title="Syllabus simulators",
    tool_prefix="syllabus_",
    state="stateless",
    tools=tuple(TOOL_DEFS),
    handle=handle_tool,
    ui_tab=None,
    summary="One-shot simulators: " + ", ".join(_FNS) + ".",
)
