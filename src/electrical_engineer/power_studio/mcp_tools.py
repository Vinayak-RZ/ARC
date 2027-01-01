"""Agent tools for the Power Systems Studio. The HTTP routes call the same ``run``."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Any

from electrical_engineer.power_studio import compute, state
from electrical_engineer.studio_kernel.registry import StudioSpec

_SESSION = {"type": "string", "description": "Saved session (default: the shared one the student sees)."}
_LIMIT = {"type": "boolean", "description": "Also work out how far the loads could all grow before the voltage collapses"}
_BUS = {"type": "string", "description": "Bus id, for example b2"}
_LINE = {"type": "string", "description": "Line id, for example l1"}


def _num(field: str) -> dict[str, Any]:
    label, unit, lo, hi = state.FIELDS[field]
    return {"type": "number", "description": f"{label} {f'({unit}) ' if unit else ''}from {lo:g} to {hi:g}"}


def _need(args: dict[str, Any], key: str) -> Any:
    if args.get(key) is None:
        raise state.PowerStudioError(f"Give {key!r}.")
    return args[key]


# verb: (description, properties, required, the edit it makes, which argument names one undo step)
_EDITS: dict[str, tuple[str, dict[str, Any], tuple[str, ...], Callable[..., None], str | None]] = {
    "add_bus": (
        f"Place a house, factory or wind turbine (at most {state.MAX_BUSES} buses). Then use connect to give it a line.",
        {"kind": {"type": "string", "enum": list(state.DEFAULT_LOAD)}, "x": _num("x"), "y": _num("y"),
         "name": {"type": "string"}},
        ("kind", "x", "y"),
        lambda d, a: state.add_bus(d, a["kind"], a["x"], a["y"], a.get("name")),
        None,
    ),
    "move_bus": (
        "Move a bus on the drawing (it does not change any number).",
        {"bus": _BUS, "x": _num("x"), "y": _num("y")},
        ("bus", "x", "y"),
        lambda d, a: state.move_bus(d, a["bus"], a["x"], a["y"]),
        "bus",
    ),
    "rename_bus": (
        "Rename a bus.",
        {"bus": _BUS, "name": {"type": "string"}},
        ("bus", "name"),
        lambda d, a: state.rename_bus(d, a["bus"], a["name"]),
        "bus",
    ),
    "remove_bus": (
        "Remove a bus with its lines, load and capacitor. The supply stays.",
        {"bus": _BUS},
        ("bus",),
        lambda d, a: state.remove_bus(d, a["bus"]),
        None,
    ),
    "connect": (
        f"Add a line between two buses (without values: {state.DEFAULT_LINE['r_ohm']} + j{state.DEFAULT_LINE['x_ohm']} ohm).",
        {"from": _BUS, "to": _BUS, "r_ohm": _num("r_ohm"), "x_ohm": _num("x_ohm")},
        ("from", "to"),
        lambda d, a: state.connect(d, a["from"], a["to"], a.get("r_ohm"), a.get("x_ohm")),
        None,
    ),
    "disconnect": (
        "Take a line away for good.",
        {"line": _LINE},
        ("line",),
        lambda d, a: state.disconnect(d, a["line"]),
        None,
    ),
    "cut": ("Cut a line: it stays drawn but carries nothing.", {"line": _LINE}, ("line",),
            lambda d, a: state.cut(d, a["line"], True), None),
    "mend": ("Mend a cut line.", {"line": _LINE}, ("line",), lambda d, a: state.cut(d, a["line"], False), None),
    "set_load": (
        "Set what a bus draws. A wind turbine's MW is negative (it makes power).",
        {"bus": _BUS, "mw": _num("mw"), "mvar": _num("mvar")},
        ("bus",),
        lambda d, a: state.set_load(d, a["bus"], a.get("mw"), a.get("mvar")),
        "bus",
    ),
    "set_capacitor": (
        "Put a capacitor at a bus, in Mvar at rated voltage (0 removes it).",
        {"bus": _BUS, "mvar": _num("capacitor_mvar")},
        ("bus", "mvar"),
        lambda d, a: state.set_capacitor(d, a["bus"], a["mvar"]),
        "bus",
    ),
    "set_base": (
        "Set the base power and the voltage level. Loads in MW and lines in ohm stay as they are.",
        {"mva": _num("mva"), "kv": _num("kv")},
        (),
        lambda d, a: state.set_base(d, a.get("mva"), a.get("kv")),
        "base",
    ),
}


def _tool(name: str, description: str, props: dict[str, Any] | None = None, required: tuple[str, ...] = ()) -> dict[str, Any]:
    schema: dict[str, Any] = {"type": "object", "properties": {**(props or {}), "session_id": _SESSION}}
    if required:
        schema["required"] = list(required)
    return {"name": f"power_studio_{name}", "description": description, "inputSchema": schema}


TOOL_DEFS: list[dict[str, Any]] = [
    _tool("get_state", "The network with its voltages and power flows, each number marked verified or unchecked.",
          {"limit": _LIMIT}),
    *(_tool(verb, f"{text} One undo step.", props, required) for verb, (text, props, required, _, _) in _EDITS.items()),
    _tool(
        "load_example",
        "Load an example network: " + "; ".join(f"{k} = {e['label']}" for k, e in state.EXAMPLES.items()),
        {"example": {"type": "string", "enum": list(state.EXAMPLES)}},
        ("example",),
    ),
    _tool(
        "compute",
        "Work out the answer for trial values without changing what the student sees.",
        {
            "loads": {"type": "object", "description": 'By bus id: {"b2": {"mw": 3, "mvar": 1}}'},
            "capacitors": {"type": "object", "description": 'Mvar by bus id: {"b2": 1}'},
            "lines": {"type": "object", "description": 'By line id: {"l1": {"open": true, "r_ohm": 1, "x_ohm": 2}}'},
            "base": {"type": "object", "description": '{"mva": 10, "kv": 11}'},
            "limit": _LIMIT,
        },
    ),
    _tool("reset", "Put the network back to the starting example."),
    _tool("undo", "Undo the last change (a student's or an agent's)."),
    _tool("redo", "Redo the change undo took back."),
]


def run(verb: str, args: dict[str, Any], *, author: str, root: Path | None = None) -> dict[str, Any]:
    """One studio action: the state afterwards, plus ``results`` computed from it."""
    args = dict(args)
    sid = args.pop("session_id", None)
    limit = args.pop("limit", False) is True
    if verb == "compute":
        network = state.trial({k: v for k, v in state.load_state(sid, root).items() if k in _NETWORK}, args)
        return {"network": network, "results": compute.answer(network, limit=limit)}
    if verb == "get_state":
        out = state.load_state(sid, root)
    elif verb in _EDITS:
        _, _, required, change, step = _EDITS[verb]
        for key in required:
            _need(args, key)
        target = "base" if step == "base" else str(args[step]) if step else None
        out = state.edit(sid, lambda d: change(d, args), author=author, op=verb, target=target, root=root)
    elif verb == "load_example":
        name = str(_need(args, "example"))
        out = state.replace_with(name, author=author, op=f"example:{name}", session_id=sid, root=root)
    elif verb == "reset":
        out = state.replace_with(state.DEFAULT_EXAMPLE, author=author, op="reset", session_id=sid, root=root)
    else:
        out = {"undo": state.undo, "redo": state.redo}[verb](author=author, session_id=sid, root=root)
    return {**out, "results": compute.answer(out, limit=limit)}


_NETWORK = ("title", "base", "buses", "lines", "loads", "capacitors")


def handle_tool(name: str, args: dict[str, Any], *, root: Path | None = None) -> dict[str, Any]:
    if name not in {t["name"] for t in TOOL_DEFS}:
        return {"error": f"unknown tool {name}"}
    return run(name.removeprefix("power_studio_"), args or {}, author="agent", root=root)


STUDIO = StudioSpec(
    id="power",
    title="Power Systems Studio",
    tool_prefix="power_studio_",
    state="session",
    tools=tuple(TOOL_DEFS),
    handle=handle_tool,
    sessions=state.STORE,
    # No ui_tab yet: the Power card still opens the syllabus simulator, which does not show this state.
    summary="A small network you wire up: voltages, line flows, dark buses and how far the load can grow, each checked a second way.",
    routes="electrical_engineer.ui_server.power_studio_routes:register_power_studio_routes",
)
