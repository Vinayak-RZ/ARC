"""MCP tools for the Signals Studio: read and change everything the student sees.

An agent changes the same shared state the open studio polls, so its edits appear in the
student's browser within about a second, with a note saying the agent made them. Readouts are
computed on the server (``compute.py``) for the current revision, so they are never stale and need
no browser; each is marked verified (a Python solver agreed) or unchecked.
"""

from __future__ import annotations

import csv
import io
import json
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
            "Read the Signals Studio: which view is open, every parameter, and the readouts for the current values, "
            "computed on the server (no browser needed), each verified by a Python solver or unchecked."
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
        "name": "signals_studio_undo",
        "description": "Undo the last change to any view's values (the student's or an agent's). The open view stays.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "signals_studio_redo",
        "description": "Redo the last undone change.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "signals_studio_export",
        "description": (
            "Export a view's (or every view's) values and readouts as JSON, and the readouts as CSV. "
            "Writes files when a directory is given; always returns the content."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "view": {**_VIEW_PROP, "description": "Only this view (optional)"},
                "directory": {"type": "string", "description": "Folder to write signals_<view>.json and .csv into (optional)"},
            },
        },
    },
]

TOOL_NAMES = frozenset(t["name"] for t in TOOL_DEFS)


def studio_url(view: str | None = None) -> str:
    from electrical_engineer.ui_server.app import ui_page_url

    return f"{ui_page_url()}?view=studio&tab=signals" + (f"&sv={view}" if view else "")


def _results_for(view: str, state: dict[str, Any]) -> dict[str, Any]:
    try:
        rs = compute_mod.readouts(view, state["views"][view])
    except SignalsStudioError as exc:
        return {"readouts": [], "revision": state["revision"], "stale": False, "error": str(exc)}
    return {"readouts": rs, "revision": state["revision"], "stale": False, "source": "server"}


def _summary(state: dict[str, Any], *, view: str | None = None, root: Path | None = None) -> dict[str, Any]:
    views = [view] if view else list(VIEWS)
    return {
        "revision": state["revision"],
        "open_view": state["view"],
        "running": bool(state.get("running")),
        "last_author": state.get("last_author"),
        "undo": int(state.get("undo") or 0),
        "redo": int(state.get("redo") or 0),
        "views": {v: state["views"][v] for v in views},
        "results": {v: _results_for(v, state) for v in views},
        "ui_url": studio_url(view or state["view"]),
        "rule": "Only readouts with status 'verified' were checked by a solver; quote anything else as unchecked.",
        "waits": False,
    }


def _csv(rows: list[dict[str, Any]]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["view", "id", "label", "value", "unit", "status", "reason"])
    for r in rows:
        value = r.get("text") if r.get("text") is not None else r.get("value")
        if isinstance(value, list):
            value = " ".join(str(v) for v in value)
        w.writerow([r["view"], r["id"], r["label"], value, r.get("unit") or "", r["status"], r.get("reason") or ""])
    return buf.getvalue()


def export(view: str | None = None, directory: str | None = None, *, root: Path | None = None) -> dict[str, Any]:
    """Values and readouts of one view (or all) as JSON and CSV; written to ``directory`` when given."""
    if view is not None and view not in VIEWS:
        raise SignalsStudioError(f"unknown view {view!r}; use one of {', '.join(VIEWS)}")
    st = state_mod.load_state(root)
    views = [view] if view else list(VIEWS)
    doc = {
        "schema": "arc.signals_studio.export.v1",
        "revision": st["revision"],
        "views": {v: {"params": st["views"][v], "readouts": _results_for(v, st)["readouts"]} for v in views},
    }
    rows = [{"view": v, **r} for v in views for r in doc["views"][v]["readouts"]]
    text = _csv(rows)
    out: dict[str, Any] = {"export": doc, "csv": text, "waits": False}
    if directory:
        d = Path(directory)
        d.mkdir(parents=True, exist_ok=True)
        stem = f"signals_{view or 'all'}"
        jp, cp = d / f"{stem}.json", d / f"{stem}.csv"
        jp.write_text(json.dumps(doc, indent=2), encoding="utf-8")
        cp.write_text(text, encoding="utf-8")
        out["paths"] = [str(jp), str(cp)]
    return out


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

        if name == "signals_studio_compute":
            view = args.get("view")
            if view not in VIEWS:
                raise SignalsStudioError(f"unknown view {view!r}; use one of {', '.join(VIEWS)}")
            base = DEFAULTS[view] if args.get("from_defaults") else state_mod.load_state(root)["views"][view]
            params, _ = validate_patch(view, dict(base), args.get("params") or {})
            return {"view": view, "params": params, "readouts": compute_mod.readouts(view, params), "waits": False}

        if name in ("signals_studio_undo", "signals_studio_redo"):
            st = state_mod.step_history(name.rsplit("_", 1)[1], author="agent", root=root)
            return _summary(st, view=st["view"], root=root)

        if name == "signals_studio_export":
            return export(args.get("view"), args.get("directory"), root=root)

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
)
