"""Agent tools for the Machines Studio. The HTTP routes call the same ``run``."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from electrical_engineer.machines_studio import compute, state
from electrical_engineer.studio_kernel.registry import StudioSpec

_SESSION = {"type": "string", "description": "Saved session (default: the shared one the student sees)."}
_SETTINGS: dict[str, Any] = {
    **{
        key: {"type": "number", "description": f"{label} {f'({unit}) ' if unit else ''}from {lo:g} to {hi:g}"}
        for key, (label, unit, lo, hi) in {**state.MOTOR_FIELDS, **state.OTHER_FIELDS}.items()
    },
    "v_follows_f": {"type": "boolean", "description": "Lower the voltage with the frequency (up to rated frequency)"},
    "follow_load": {"type": "boolean", "description": "true: drop the chosen slip or speed and look where the load settles"},
}


def _tool(name: str, description: str, props: dict[str, Any] | None = None, required: tuple[str, ...] = ()) -> dict[str, Any]:
    schema: dict[str, Any] = {"type": "object", "properties": {**(props or {}), "session_id": _SESSION}}
    if required:
        schema["required"] = list(required)
    return {"name": f"machines_studio_{name}", "description": description, "inputSchema": schema}


TOOL_DEFS: list[dict[str, Any]] = [
    _tool("get_state", "The induction motor, its load and the chosen point, with every result marked verified or unchecked."),
    _tool(
        "set",
        "Change any motor value, the load, or the chosen slip or speed. Reactances are given at rated frequency; "
        "the motor is star connected. One undo step.",
        _SETTINGS,
    ),
    _tool(
        "load_example",
        "Load a course motor: " + "; ".join(f"{k} = {e['label']}" for k, e in state.EXAMPLES.items()),
        {"example": {"type": "string", "enum": list(state.EXAMPLES)}},
        ("example",),
    ),
    _tool(
        "compute",
        "Work out results for trial values without changing what the student sees (same fields as machines_studio_set).",
        {**_SETTINGS, "curve": {"type": "boolean", "description": "Also return the torque-speed curve points"}},
    ),
    _tool("reset", "Put the motor back to the starting example."),
    _tool("undo", "Undo the last change (a student's or an agent's)."),
    _tool("redo", "Redo the change undo took back."),
]


def run(verb: str, args: dict[str, Any], *, author: str, curve: bool, root: Path | None = None) -> dict[str, Any]:
    """One studio action: the state afterwards, plus ``results`` computed from it."""
    args = dict(args)
    sid = args.pop("session_id", None)
    if verb == "compute":
        curve = args.pop("curve", curve) is True
        current = state.load_state(sid, root)
        trial = state.apply_values(current, args)
        return {"settings": {k: trial[k] for k in ("motor", "load_nm", "v_follows_f", "slip", "speed_rpm")},
                "results": compute.answer(trial, curve=curve)}
    if verb == "get_state":
        out = state.load_state(sid, root)
    elif verb == "set":
        out = state.set_values(args, author=author, session_id=sid, root=root)
    elif verb == "load_example":
        out = state.load_example(str(args.get("example")), author=author, session_id=sid, root=root)
    else:
        out = {"reset": state.reset, "undo": state.undo, "redo": state.redo}[verb](author=author, session_id=sid, root=root)
    return {**out, "results": compute.answer(out, curve=curve)}


def handle_tool(name: str, args: dict[str, Any], *, root: Path | None = None) -> dict[str, Any]:
    if name not in {t["name"] for t in TOOL_DEFS}:
        return {"error": f"unknown tool {name}"}
    return run(name.removeprefix("machines_studio_"), args or {}, author="agent", curve=False, root=root)


STUDIO = StudioSpec(
    id="machines",
    title="Machines Studio",
    tool_prefix="machines_studio_",
    state="session",
    tools=tuple(TOOL_DEFS),
    handle=handle_tool,
    sessions=state.STORE,
    # No ui_tab yet: the Machines card still opens the syllabus simulator, which does not show this state.
    summary="Induction motor: torque-speed curve, peak, starting torque and where a load settles, each checked a second way.",
    routes="electrical_engineer.ui_server.machines_studio_routes:register_machines_studio_routes",
)
