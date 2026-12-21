"""MCP: the syllabus simulators, one stateless tool over ``studio_kernel/simulators``."""

from __future__ import annotations

from typing import Any

from electrical_engineer.studio_kernel import simulators
from electrical_engineer.studio_kernel.registry import StudioSpec

KINDS = simulators.KINDS


def _description() -> str:
    lines = ["Run a one-shot syllabus simulator and get numbers plus figures. `params` per studio (all optional):"]
    for kind in KINDS:
        props = simulators.params_schema(kind)["properties"]
        shown = [
            f"{k}={'|'.join(v['enum'])}" if v.get("enum") else k
            for k, v in props.items()
            if k not in simulators.COMMON_PARAMS
        ]
        lines.append(f"- {kind}: {', '.join(shown)}")
    return "\n".join(lines)


TOOL_DEFS: list[dict[str, Any]] = [
    {
        "name": "syllabus_simulate",
        "description": _description(),
        "inputSchema": {
            "type": "object",
            "properties": {
                "studio": {"type": "string", "enum": list(KINDS)},
                "params": {"type": "object", "description": "Inputs for that studio; see the description."},
            },
            "required": ["studio"],
        },
    }
]


def handle_tool(name: str, args: dict[str, Any]) -> dict[str, Any]:
    if name != "syllabus_simulate":
        return {"ok": False, "error": "unknown tool"}
    params = args.get("params") or {}
    if not isinstance(params, dict):
        return {"ok": False, "error": "params must be an object"}
    return simulators.run(str(args.get("studio") or ""), params)


STUDIO = StudioSpec(
    id="syllabus",
    title="Syllabus simulators",
    tool_prefix="syllabus_",
    state="stateless",
    tools=tuple(TOOL_DEFS),
    handle=handle_tool,
    ui_tab=None,
    summary="One-shot simulators: " + ", ".join(KINDS) + ".",
    routes="electrical_engineer.ui_server.syllabus_routes:register_syllabus_routes",
)
