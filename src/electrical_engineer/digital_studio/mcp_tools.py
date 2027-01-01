"""MCP tool defs and handlers for Digital Studio."""

from __future__ import annotations

from contextlib import nullcontext
from typing import Any

from electrical_engineer.digital_studio import seqtiming as seq_mod
from electrical_engineer.digital_studio import session as session_mod
from electrical_engineer.digital_studio import timing as timing_mod
from electrical_engineer.digital_studio.minimize import minimize_diagram
from electrical_engineer.digital_studio.schema import StudioError, parse_diagram
from electrical_engineer.digital_studio.simulate import simulate_sequence
from electrical_engineer.digital_studio.sync import table_from_fsm
from electrical_engineer.digital_studio.validate import validate
from electrical_engineer.studio_kernel.registry import StudioSpec
from electrical_engineer.studio_kernel.session import export_path, write_export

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
        "name": "digital_studio_timing_analyze",
        "description": (
            "Gate-level static timing (critical path, fmax), transport-delay waveforms, glitches and an "
            "exhaustive hazard scan. Give session_id (uses diagram.logic) or a logic object; optional stimulus."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "session_id": {"type": "string"},
                "logic": {"type": "object"},
                "stimulus": {"type": "object"},
            },
        },
    },
    {
        "name": "digital_studio_fix_hazard",
        "description": (
            "Add the consensus term that removes a static-1 hazard. Give session_id (saved to the session) "
            "or a logic object; optional hazard (from timing_analyze), default the first fixable one."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "session_id": {"type": "string"},
                "logic": {"type": "object"},
                "hazard": {"type": "object"},
            },
        },
    },
    {
        "name": "digital_studio_seq_analyze",
        "description": (
            "Sequential timing: a register-to-register path (setup/hold slack, f_max, violation "
            "waveforms) or a ripple vs synchronous counter (settle time, transients, decoder glitches). "
            "Give a seq object or a session_id whose diagram has one; optional cycles."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "session_id": {"type": "string"},
                "seq": {"type": "object"},
                "cycles": {"type": "integer"},
            },
        },
    },
    {
        "name": "digital_studio_fsm_timing",
        "description": (
            "Setup/hold slack of the open state machine's minimised next-state (and Mealy output) "
            "logic at a clock frequency. Params: encoding, ff {tcq_ns,tsu_ns,th_ns}, "
            "gates {not_ns,and_ns,or_ns}, f_clk_mhz."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "session_id": {"type": "string"},
                "encoding": {"type": "string"},
                "ff": {"type": "object"},
                "gates": {"type": "object"},
                "f_clk_mhz": {"type": "number"},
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
        if name in ("digital_studio_timing_analyze", "digital_studio_fix_hazard"):
            # The fix is worked out from the saved logic, so nobody may save in between.
            fixes_saved = name == "digital_studio_fix_hazard" and args.get("session_id")
            with session_mod.STORE.lock() if fixes_saved else nullcontext():
                return _timing_tool(name, args)
        if name == "digital_studio_seq_analyze":
            return _seq_tool(args)
        sid = str(args.get("session_id") or "")
        if not sid:
            return {"error": "session_id required", "waits": False}
        if name in ("digital_studio_add_state", "digital_studio_add_transition", "digital_studio_set_minterms"):
            with session_mod.STORE.lock():
                out = _edit_tool(name, sid, args)
            out["ui_url"] = f"{ui_page_url()}?view=studio&tab=digital&session={sid}"
            out["waits"] = False
            return out
        payload = session_mod.load_session(sid)
        diagram = payload["diagram"]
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
        if name == "digital_studio_fsm_timing":
            result = seq_mod.fsm_slack(diagram, args)
            result["ui_url"] = f"{ui_page_url()}?view=studio&tab=digital&session={sid}"
            result["waits"] = False
            return result
        if name == "digital_studio_export":
            path = export_path(str(args.get("path") or f"{sid}.diagram.json"))
            path = write_export(path, diagram)
            return {"path": str(path), "revision": payload.get("revision"), "waits": False}
        return {"error": f"unknown digital studio tool {name}", "waits": False}
    except StudioError as exc:
        return {"error": str(exc), "waits": False}


def _edit_tool(name: str, sid: str, args: dict[str, Any]) -> dict[str, Any]:
    """An agent's edit of the saved diagram. Call it holding the store's lock."""
    diagram = session_mod.load_session(sid)["diagram"]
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
        return session_mod.apply_diagram(
            sid, diagram, author="agent", op="add_state", target=st["id"], auto_sync_table=False
        )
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
        return session_mod.apply_diagram(
            sid, diagram, author="agent", op="add_transition", target=tid, auto_sync_table=False
        )
    comb = diagram.setdefault("combinational", {})
    if args.get("n_vars") is not None:
        comb["n_vars"] = int(args["n_vars"])
    comb["minterms"] = [int(x) for x in (args.get("minterms") or [])]
    comb["dont_cares"] = [int(x) for x in (args.get("dont_cares") or [])]
    diagram["meta"]["active_panel"] = "kmap"
    return session_mod.apply_diagram(
        sid, diagram, author="agent", op="set_minterms", auto_sync_table=False
    )


def _timing_tool(name: str, args: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.ui_server.app import ui_page_url

    sid = str(args.get("session_id") or "")
    payload = session_mod.load_session(sid) if sid else None
    logic = args.get("logic") or ((payload or {}).get("diagram") or {}).get("logic")
    if not logic:
        return {"error": "session_id with a logic diagram, or a logic object, is required", "waits": False}
    ui = f"{ui_page_url()}?view=studio&tab=digital&session={sid}" if sid else None
    if name == "digital_studio_timing_analyze":
        result = timing_mod.analyze(logic, args.get("stimulus"))
        result["ui_url"] = ui
        result["waits"] = False
        return result
    hazard = args.get("hazard")
    if not isinstance(hazard, dict):
        hazards = timing_mod.analyze(logic)["hazards"]
        hazard = next((h for h in hazards if h["fixable"]), None)
        if hazard is None:
            return {"error": "no fixable static-1 hazard found", "waits": False}
    new_logic, added = timing_mod.fix_hazard(logic, hazard)
    out: dict[str, Any] = {"ok": True, "logic": new_logic, "added_gate": added, "waits": False, "ui_url": ui}
    if payload is not None:
        diagram = dict(payload["diagram"])
        diagram["logic"] = new_logic
        saved = session_mod.apply_diagram(
            sid, diagram, author="agent", op="fix_hazard", target=added, auto_sync_table=False
        )
        out["revision"] = saved["revision"]
    return out


def _seq_tool(args: dict[str, Any]) -> dict[str, Any]:
    from electrical_engineer.ui_server.app import ui_page_url

    sid = str(args.get("session_id") or "")
    seq = args.get("seq")
    if seq is None and sid:
        seq = (session_mod.load_session(sid)["diagram"]).get("seq")
    if not seq:
        return {"error": "session_id with a seq diagram, or a seq object, is required", "waits": False}
    result = seq_mod.analyze(seq, args.get("cycles"))
    result["ui_url"] = f"{ui_page_url()}?view=studio&tab=digital&session={sid}" if sid else None
    result["waits"] = False
    return result


STUDIO = StudioSpec(
    id="digital",
    title="Digital Studio",
    tool_prefix="digital_studio_",
    state="session",
    tools=tuple(TOOL_DEFS),
    handle=handle_tool,
    sessions=session_mod.STORE,
    ui_tab="digital",
    summary="State machines, state tables, K-map minimisation, gate timing and hazards.",
    routes="electrical_engineer.ui_server.digital_studio_routes:register_digital_studio_routes",
)
