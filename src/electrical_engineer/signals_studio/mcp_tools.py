"""MCP tools for the Signals Studio: read and change everything the student sees.

An agent changes the same shared state the open studio polls, so its edits appear in the
student's browser within about a second, with a note saying the agent made them.

Readouts come from ``compute.py`` on the server, for the values as they are now, so an agent gets
current numbers whether or not a browser is open. Each is marked ``verified`` (a Python solver in
``engines/solvers/signals.py`` agreed) or ``unchecked``. They are returned, never written to disk.
The browser keeps its own JavaScript copy of the maths for live dragging; ``parity.py`` and the
``signals-parity`` e2e test keep the two in step.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from electrical_engineer.signals_studio import compute as compute_mod
from electrical_engineer.signals_studio import state as state_mod
from electrical_engineer.signals_studio.schema import (
    DEFAULTS,
    EXAMPLES,
    FIELDS,
    VIEWS,
    SignalsStudioError,
    validate_patch,
)
from electrical_engineer.studio_kernel.registry import StudioSpec

_WS_PROP = {
    "type": "string",
    "description": "Workspace (default: the shared one the student sees). From signals_studio_list_workspaces / open_workspace.",
}
_VIEW_PROP = {"type": "string", "enum": list(VIEWS), "description": "Studio view: " + ", ".join(VIEWS)}


def _fields_text() -> str:
    lines = []
    for view, fields in FIELDS.items():
        lines.append(f"{view}: " + "; ".join(f"{k} = {v}" for k, v in fields.items()))
    return "\n".join(lines)


def _examples_text() -> str:
    return "; ".join(f"{view}: " + ", ".join(EXAMPLES[view]) for view in EXAMPLES)


TOOL_DEFS: list[dict[str, Any]] = [
    {
        "name": "signals_studio_get_state",
        "description": (
            "Read the Signals Studio: which view is open, every parameter, and each view's readouts, computed on "
            "the server for the current values (each 'verified' by a Python solver or 'unchecked'). No browser needed."
        ),
        "inputSchema": {"type": "object", "properties": {"view": {**_VIEW_PROP, "description": "Only this view (optional)"}}},
    },
    {
        "name": "signals_studio_set",
        "description": (
            "Change any Signals Studio values, in any valid range, and (by default) open that view so the student "
            "sees it. Only the fields you give change; signal objects merge field by field. Fields:\n" + _fields_text()
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "view": _VIEW_PROP,
                "params": {"type": "object", "description": "Fields to change, e.g. {\"x\": {\"width\": 4}, \"t\": 2}"},
                "show": {"type": "boolean", "description": "Open this view in the studio (default true)"},
            },
            "required": ["view", "params"],
        },
    },
    {
        "name": "signals_studio_load_example",
        "description": "Load a worked course example into a view and open it. Examples: " + _examples_text(),
        "inputSchema": {
            "type": "object",
            "properties": {"view": _VIEW_PROP, "example": {"type": "string"}},
            "required": ["view", "example"],
        },
    },
    {
        "name": "signals_studio_show",
        "description": "Open a view in the studio and/or start or stop its animation (the toolbar's Start/Stop).",
        "inputSchema": {
            "type": "object",
            "properties": {"view": _VIEW_PROP, "running": {"type": "boolean"}},
        },
    },
    {
        "name": "signals_studio_compute",
        "description": (
            "Compute a view's readouts for the given values without changing what the student sees. "
            "Missing fields take the view's current values (or defaults with from_defaults). Same fields as signals_studio_set."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "view": _VIEW_PROP,
                "params": {"type": "object", "description": "Fields to use, e.g. {\"wave\": \"triangle\", \"N\": 9}"},
                "from_defaults": {"type": "boolean", "description": "Start from the view's defaults, not its current values"},
            },
            "required": ["view"],
        },
    },
    {
        "name": "signals_studio_reset",
        "description": "Put one view, or every view when none is given, back to its default values.",
        "inputSchema": {"type": "object", "properties": {"view": _VIEW_PROP}},
    },
]

TOOL_DEFS += [
    {
        "name": "signals_studio_undo",
        "description": "Undo the last change to the workspace's values (a student's or an agent's). Returns the new state.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "signals_studio_redo",
        "description": "Redo the change undo took back.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "signals_studio_export",
        "description": (
            "Write the workspace's state, each view's readouts (JSON), the plotted traces (CSV) and the figures "
            "(SVG and PNG) for one view or all. Files go to the run folder when the workspace is a run's. Returns paths."
        ),
        "inputSchema": {"type": "object", "properties": {"view": {**_VIEW_PROP, "description": "Only this view (optional)"}}},
    },
    {
        "name": "signals_studio_list_workspaces",
        "description": "Recently changed Signals workspaces (the shared default one included).",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "signals_studio_open_workspace",
        "description": (
            "Open a workspace, creating it if new: by name, or a problem run's own workspace with run_id "
            "(its exports go to that run's folder). Returns its state; pass its 'workspace' to the other tools."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {"workspace": {"type": "string"}, "title": {"type": "string"}, "run_id": {"type": "string"}},
        },
    },
    {
        "name": "signals_studio_add_note",
        "description": "Pin a short note to the workspace (optionally to one view) that the student sees.",
        "inputSchema": {"type": "object", "properties": {"text": {"type": "string"}, "view": _VIEW_PROP}, "required": ["text"]},
    },
]
for _tool in TOOL_DEFS:
    if _tool["name"] not in ("signals_studio_list_workspaces", "signals_studio_open_workspace"):
        _tool["inputSchema"].setdefault("properties", {})["workspace"] = _WS_PROP

TOOL_NAMES = frozenset(t["name"] for t in TOOL_DEFS)


def studio_url(view: str | None = None, workspace: str | None = None) -> str:
    from electrical_engineer.ui_server.app import ui_page_url

    url = f"{ui_page_url()}?view=studio&tab=signals" + (f"&sv={view}" if view else "")
    if workspace and workspace != state_mod.DEFAULT:
        url += f"&sw={workspace}"
    return url


def _results_for(view: str, state: dict[str, Any]) -> dict[str, Any]:
    """Readouts for one view at the current values, computed here (no browser involved)."""
    try:
        readouts = compute_mod.readouts(view, state["views"][view])
    except SignalsStudioError as exc:
        return {"readouts": [], "revision": state["revision"], "stale": False, "source": "server", "error": f"could not compute: {exc}"}
    return {"readouts": readouts, "revision": state["revision"], "stale": False, "source": "server"}


def _summary(state: dict[str, Any], *, view: str | None = None, root: Path | None = None) -> dict[str, Any]:
    views = [view] if view else list(VIEWS)
    return {
        "workspace": state["workspace"],
        "revision": state["revision"],
        "can_undo": state.get("can_undo", False),
        "can_redo": state.get("can_redo", False),
        "notes": state.get("notes", [])[-5:],
        "open_view": state["view"],
        "running": bool(state.get("running")),
        "last_author": state.get("last_author"),
        "views": {v: state["views"][v] for v in views},
        "results": {v: _results_for(v, state) for v in views},
        "ui_url": studio_url(view or state["view"], state["workspace"]),
        "rule": "Only readouts with status 'verified' were checked by a solver; quote anything else as unchecked.",
        "waits": False,
    }


def handle_tool(name: str, args: dict[str, Any], *, root: Path | None = None) -> dict[str, Any]:
    args = args or {}
    ws = args.get("workspace")
    try:
        if name == "signals_studio_get_state":
            view = args.get("view")
            if view is not None and view not in VIEWS:
                raise SignalsStudioError(f"unknown view {view!r}; use one of {', '.join(VIEWS)}")
            return _summary(state_mod.load_state(root, workspace=ws), view=view, root=root)

        if name == "signals_studio_set":
            view = args.get("view")
            st = state_mod.apply_change(
                author="agent", view=view, params=args.get("params"), show=args.get("show", True) is not False, workspace=ws, root=root
            )
            out = _summary(st, view=view, root=root)
            out["changed"] = st.get("changed", {})
            return out

        if name == "signals_studio_load_example":
            view = args.get("view")
            ex = EXAMPLES.get(view or "", {}).get(str(args.get("example")))
            if ex is None:
                options = {v: {k: e["label"] for k, e in EXAMPLES[v].items()} for v in EXAMPLES}
                return {"error": f"unknown example {args.get('example')!r} for view {view!r}", "examples": options, "waits": False}
            st = state_mod.apply_change(author="agent", view=view, params=ex["params"], show=True, op=f"example:{args['example']}", workspace=ws, root=root)
            out = _summary(st, view=view, root=root)
            out["loaded"] = ex["label"]
            return out

        if name == "signals_studio_show":
            view = args.get("view")
            running = args.get("running")
            if view is None and running is None:
                raise SignalsStudioError("give a view to open, running true/false, or both")
            st = state_mod.apply_change(author="agent", view=view, show=view is not None, running=running, op="show", workspace=ws, root=root)
            return _summary(st, view=view, root=root)

        if name == "signals_studio_compute":
            view = args.get("view")
            if view not in VIEWS:
                raise SignalsStudioError(f"unknown view {view!r}; use one of {', '.join(VIEWS)}")
            base = DEFAULTS[view] if args.get("from_defaults") else state_mod.load_state(root, workspace=ws)["views"][view]
            params, _ = validate_patch(view, dict(base), args.get("params") or {})
            return {
                "view": view,
                "params": params,
                "readouts": compute_mod.readouts(view, params),
                "rule": "Only readouts with status 'verified' were checked by a solver; quote anything else as unchecked.",
                "waits": False,
            }

        if name == "signals_studio_reset":
            view = args.get("view")
            st = state_mod.reset(author="agent", view=view, workspace=ws, root=root)
            out = _summary(st, view=view, root=root)
            out["defaults"] = DEFAULTS[view] if view else "all views"
            return out

        if name in ("signals_studio_undo", "signals_studio_redo"):
            step = state_mod.undo if name.endswith("undo") else state_mod.redo
            return _summary(step(author="agent", workspace=ws, root=root), view=None, root=root)

        if name == "signals_studio_export":
            from electrical_engineer.signals_studio import export as export_mod

            return export_mod.export(workspace=ws, view=args.get("view"), root=root)

        if name == "signals_studio_list_workspaces":
            return {"workspaces": state_mod.list_workspaces(root), "waits": False}

        if name == "signals_studio_open_workspace":
            st = state_mod.open_workspace(args.get("workspace"), title=args.get("title"), run_id=args.get("run_id"), root=root)
            out = _summary(st, view=st["view"], root=root)
            out["title"] = st["title"]
            out["run_binding"] = st.get("run_binding")
            return out

        if name == "signals_studio_add_note":
            st = state_mod.add_note(str(args.get("text") or ""), author="agent", view=args.get("view"), workspace=ws, root=root)
            return {"workspace": st["workspace"], "revision": st["revision"], "notes": st["notes"][-5:], "waits": False}

        return {"error": f"unknown tool {name}", "waits": False}
    except SignalsStudioError as exc:
        return {"error": str(exc), "waits": False}


STUDIO = StudioSpec(
    id="signals",
    title="Signals Studio",
    tool_prefix="signals_studio_",
    state="session",
    tools=tuple(TOOL_DEFS),
    handle=handle_tool,
    sessions=state_mod.STORE,
    ui_tab="signals",
    summary="Convolution, Fourier series and transform, Laplace, sampling, filters, discrete signals (DTFT, Z, DFT), LTI systems.",
    routes="electrical_engineer.ui_server.signals_studio_routes:register_signals_studio_routes",
)
