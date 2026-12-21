"""MCP tools for the Signals Studio: read and change everything the student sees.

An agent changes the same shared state the open studio polls, so its edits appear in the
student's browser within about a second, with a note saying the agent made them. The numbers
the studio computes come back through ``signals_studio_get_state``, each still marked Verified
(a Python solver agreed) or unchecked, and flagged stale until the studio has recomputed them.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from electrical_engineer.signals_studio import state as state_mod
from electrical_engineer.signals_studio.schema import (
    DEFAULTS,
    EXAMPLES,
    FIELDS,
    VIEWS,
    SignalsStudioError,
)
from electrical_engineer.studio_kernel.registry import StudioSpec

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
            "Read the Signals Studio: which view is open, every parameter, and the readouts the open studio "
            "last computed (each Verified by a Python solver or unchecked, with a stale flag). Call after a change, "
            "giving the studio a second or two to recompute."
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
        "name": "signals_studio_reset",
        "description": "Put one view, or every view when none is given, back to its default values.",
        "inputSchema": {"type": "object", "properties": {"view": _VIEW_PROP}},
    },
]

TOOL_NAMES = frozenset(t["name"] for t in TOOL_DEFS)


def studio_url(view: str | None = None) -> str:
    from electrical_engineer.ui_server.app import ui_page_url

    return f"{ui_page_url()}?view=studio&tab=signals" + (f"&sv={view}" if view else "")


def _results_for(view: str, state: dict[str, Any], results: dict[str, Any]) -> dict[str, Any]:
    r = results.get(view)
    if not r:
        return {
            "readouts": [],
            "stale": True,
            "note": "No readouts yet: open the studio on this view and they appear within a couple of seconds.",
        }
    stale = int(r.get("revision") or 0) < int(state["revision"])
    out = {"readouts": r.get("readouts") or [], "revision": r.get("revision"), "stale": stale}
    if stale:
        out["note"] = (
            "These readouts are from before the latest change. The studio recomputes when it is open on this view; "
            "read again in a moment. Don't present them as current."
        )
    return out


def _summary(state: dict[str, Any], *, view: str | None = None, root: Path | None = None) -> dict[str, Any]:
    results = state_mod.load_results(root)
    views = [view] if view else list(VIEWS)
    return {
        "revision": state["revision"],
        "open_view": state["view"],
        "running": bool(state.get("running")),
        "last_author": state.get("last_author"),
        "views": {v: state["views"][v] for v in views},
        "results": {v: _results_for(v, state, results) for v in views},
        "ui_url": studio_url(view or state["view"]),
        "rule": "Only readouts with status 'verified' were checked by a solver; quote anything else as unchecked.",
        "waits": False,
    }


def handle_tool(name: str, args: dict[str, Any], *, root: Path | None = None) -> dict[str, Any]:
    args = args or {}
    try:
        if name == "signals_studio_get_state":
            view = args.get("view")
            if view is not None and view not in VIEWS:
                raise SignalsStudioError(f"unknown view {view!r}; use one of {', '.join(VIEWS)}")
            return _summary(state_mod.load_state(root), view=view, root=root)

        if name == "signals_studio_set":
            view = args.get("view")
            st = state_mod.apply_change(
                author="agent", view=view, params=args.get("params"), show=args.get("show", True) is not False, root=root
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
            st = state_mod.apply_change(author="agent", view=view, params=ex["params"], show=True, op=f"example:{args['example']}", root=root)
            out = _summary(st, view=view, root=root)
            out["loaded"] = ex["label"]
            return out

        if name == "signals_studio_show":
            view = args.get("view")
            running = args.get("running")
            if view is None and running is None:
                raise SignalsStudioError("give a view to open, running true/false, or both")
            st = state_mod.apply_change(author="agent", view=view, show=view is not None, running=running, op="show", root=root)
            return _summary(st, view=view, root=root)

        if name == "signals_studio_reset":
            view = args.get("view")
            st = state_mod.reset(author="agent", view=view, root=root)
            out = _summary(st, view=view, root=root)
            out["defaults"] = DEFAULTS[view] if view else "all views"
            return out

        return {"error": f"unknown tool {name}", "waits": False}
    except SignalsStudioError as exc:
        return {"error": str(exc), "waits": False}


STUDIO = StudioSpec(
    id="signals",
    title="Signals Studio",
    tool_prefix="signals_studio_",
    state="singleton",
    tools=tuple(TOOL_DEFS),
    handle=handle_tool,
    ui_tab="signals",
    summary="Convolution, Fourier series and transform, Laplace, sampling, filters, discrete signals.",
    routes="electrical_engineer.ui_server.signals_studio_routes:register_signals_studio_routes",
)
