"""MCP: syllabus studio simulate."""

from __future__ import annotations

from typing import Any

from electrical_engineer.studio_kernel import syllabus
from electrical_engineer.studio_kernel.registry import StudioSpec

TOOL_DEFS: list[dict[str, Any]] = [
    {
        "name": "syllabus_simulate",
        "description": "Simulate a syllabus studio (dcdc, rectifier, inverter, signals, bridge, smith, machine, power, idmt, digital, circuit, meter).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "studio": {"type": "string"},
                "params": {"type": "object"},
            },
            "required": ["studio"],
        },
    }
]

_FNS = {
    "dcdc": syllabus.dcdc,
    "rectifier": syllabus.rectifier,
    "inverter": syllabus.inverter,
    "signals": syllabus.signals,
    "bridge": syllabus.bridge,
    "smith": syllabus.smith_stub,
    "machine": syllabus.machine_case,
    "power": syllabus.power_study,
    "idmt": syllabus.idmt,
    "digital": syllabus.digital_timing,
    "circuit": syllabus.circuit_study,
    "meter": syllabus.meter,
}


# The syllabus simulator kinds, for the UI catalog check and /api/studios.
KINDS: tuple[str, ...] = tuple(_FNS)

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
    routes="electrical_engineer.ui_server.syllabus_routes:register_syllabus_routes",
)
