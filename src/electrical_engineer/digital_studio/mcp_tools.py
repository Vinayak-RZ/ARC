"""MCP tool defs and handlers for Digital Studio."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from electrical_engineer.digital_studio import session as session_mod
from electrical_engineer.digital_studio.minimize import minimize_diagram
from electrical_engineer.digital_studio.schema import StudioError, parse_diagram
from electrical_engineer.digital_studio.simulate import simulate_sequence
from electrical_engineer.digital_studio.sync import table_from_fsm
from electrical_engineer.digital_studio.validate import validate

TOOL_DEFS: list[dict[str, Any]] = [
    {
        "name": "digital_studio_create",
        "description": "Create a Digital Studio session (FSM / K-map). Optional golden: sequence_detector_101, kmap_three_var, traffic_light.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "golden": {"type": "string"},
            },
        },
    },
    {
        "name": "digital_studio_add_state",
        "description": "Add an FSM state to a Digital Studio session.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "session_id": {"type": "string"},
                "state_id": {"type": "string"},
                "label": {"type": "string"},
                "output": {"type": "string"},
                "initial": {"type": "boolean"},
                "x": {"type": "number"},
                "y": {"type": "number"},
            },
            "required": ["session_id", "state_id"],
        },
    },
    {
        "name": "digital_studio_add_transition",
        "description": "Add an FSM transition.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "session_id": {"type": "string"},
                "transition_id": {"type": "string"},
                "from": {"type": "string"},
                "to": {"type": "string"},
                "input": {"type": "string"},
                "output": {"type": "string"},
            },
            "required": ["session_id", "from", "to", "input"],
        },
    },
    {
        "name": "digital_studio_set_minterms",
        "description": "Set combinational minterms / dont_cares for K-map minimize.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "session_id": {"type": "string"},
                "n_vars": {"type": "integer"},
                "minterms": {"type": "array", "items": {"type": "integer"}},
                "dont_cares": {"type": "array", "items": {"type": "integer"}},
            },
            "required": ["session_id", "minterms"],
        },
    },
    {
        "name": "digital_studio_validate",
        "description": "Validate FSM / table consistency.",
        "inputSchema": {
            "type": "object",
            "properties": {"session_id": {"type": "string"}},
            "required": ["session_id"],
        },
    },
    {
        "name": "digital_studio_minimize",
        "description": "Minimize K-map / truth via checked kmap_minimize.",
        "inputSchema": {
            "type": "object",
            "properties": {"session_id": {"type": "string"}},
            "required": ["session_id"],
        },
    },
    {
        "name": "digital_studio_simulate",
        "description": "Simulate an input string on the FSM; returns trace and output_string.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "session_id": {"type": "string"},
                "input_string": {"type": "string"},
            },
            "required": ["session_id"],
        },
    },
    {
        "name": "digital_studio_export",
        "description": "Export diagram JSON.",
        "inputSchema": {
            "type": "object",
            "properties": {"session_id": {"type": "string"}, "path": {"type": "string"}},
            "required": ["session_id"],
        },
    },
]


def handle_tool(name: str, args: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.ui_server.app import ui_page_url

    try:
        if name == "digital_studio_create":
            title = str(args.get("title") or "Digital Studio")
            golden = str(args.get("golden") or "") or None
            payload = session_mod.create_session(title, golden=golden)
            sid = payload["session_id"]
            return {
                "session_id": sid,
                "revision": payload["revision"],
                "diagram": payload["diagram"],
                "ui_url": f"{ui_page_url()}?view=studio&tab=digital&session={sid}",
                "waits": False,
            }
        sid = str(args.get("session_id") or "")
        if not sid:
            return {"error": "session_id required", "waits": False}
        payload = session_mod.load_session(sid)
        diagram = payload["diagram"]
        if name == "digital_studio_add_state":
            st = {
                "id": str(args["state_id"]),
                "label": str(args.get("label") or args["state_id"]),
                "output": str(args["output"]) if args.get("output") is not None else "0",
                "initial": bool(args.get("initial")),
                "x": float(args.get("x") or 80),
                "y": float(args.get("y") or 80),
            }
            diagram["fsm"]["states"].append(st)
            diagram = table_from_fsm(parse_diagram(diagram))
            out = session_mod.apply_diagram(
                sid, diagram, author="agent", op="add_state", target=st["id"], auto_sync_table=False
            )
            out["ui_url"] = f"{ui_page_url()}?view=studio&tab=digital&session={sid}"
            out["waits"] = False
            return out
        if name == "digital_studio_add_transition":
            tid = str(args.get("transition_id") or f"t{len(diagram['fsm']['transitions']) + 1}")
            tr = {
                "id": tid,
                "from": str(args["from"]),
                "to": str(args["to"]),
                "input": str(args["input"]),
                "output": str(args["output"]) if args.get("output") is not None else None,
            }
            diagram["fsm"]["transitions"].append(tr)
            diagram = table_from_fsm(parse_diagram(diagram))
            out = session_mod.apply_diagram(
                sid, diagram, author="agent", op="add_transition", target=tid, auto_sync_table=False
            )
            out["ui_url"] = f"{ui_page_url()}?view=studio&tab=digital&session={sid}"
            out["waits"] = False
            return out
        if name == "digital_studio_set_minterms":
            comb = diagram.setdefault("combinational", {})
            if args.get("n_vars") is not None:
                comb["n_vars"] = int(args["n_vars"])
            comb["minterms"] = [int(x) for x in (args.get("minterms") or [])]
            comb["dont_cares"] = [int(x) for x in (args.get("dont_cares") or [])]
            diagram["meta"]["active_panel"] = "kmap"
            out = session_mod.apply_diagram(
                sid, diagram, author="agent", op="set_minterms", auto_sync_table=False
            )
            out["ui_url"] = f"{ui_page_url()}?view=studio&tab=digital&session={sid}"
            out["waits"] = False
            return out
        if name == "digital_studio_validate":
            result = validate(diagram)
            result["ui_url"] = f"{ui_page_url()}?view=studio&tab=digital&session={sid}"
            result["waits"] = False
            return result
        if name == "digital_studio_minimize":
            result = minimize_diagram(diagram)
            result["ui_url"] = f"{ui_page_url()}?view=studio&tab=digital&session={sid}"
            result["waits"] = False
            return result
        if name == "digital_studio_simulate":
            input_string = str(
                args.get("input_string")
                or diagram.get("meta", {}).get("sim_example")
                or ""
            )
            result = simulate_sequence(diagram, input_string)
            if result.get("ok"):
                session_mod.store_sim_result(sid, result)
            result["ui_url"] = f"{ui_page_url()}?view=studio&tab=digital&session={sid}"
            result["waits"] = False
            return result
        if name == "digital_studio_export":
            path = Path(str(args["path"])) if args.get("path") else Path(f"{sid}.diagram.json")
            path.write_text(json.dumps(diagram, indent=2), encoding="utf-8")
            return {"path": str(path), "revision": payload.get("revision"), "waits": False}
        return {"error": f"unknown digital studio tool {name}", "waits": False}
    except StudioError as exc:
        return {"error": str(exc), "waits": False}
