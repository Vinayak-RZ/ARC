"""JSON-RPC MCP stdio. Never waits on humans.

Two kinds of tools:

- ``CORE_TOOLS``: the always-on verbs (catalog, retrieve, attach, propose, label, clarify, plus
  reference, evidence, visual kit and trap checks), defined and handled in this file.
- Studio tools: assembled from ``studio_kernel.registry``. Each studio registers a ``StudioSpec``;
  this file never imports a studio by name. See ``docs/studios/ADDING_A_STUDIO.md``.
"""

from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path
from typing import Any

from electrical_engineer.capabilities import CapabilityError, bind
from electrical_engineer.catalog import list_workflow_ids
from electrical_engineer.compose.graph import ComposeError, compose
from electrical_engineer.rag.retrieve import retrieve
from electrical_engineer.runner.fsm import parse_recipe
from electrical_engineer.runner.runs import (
    UnsafePathError,
    create_run_dir,
    new_run_id,
    project_root,
    safe_join,
)
from electrical_engineer.studio_kernel import registry
from electrical_engineer.unchecked import UNCHECKED

ASK_ON_MCP = {"photo-to-netlist", "compose-from-parts", "control-diagram-to-model"}
HOST_ATTACHMENTS = frozenset(
    {
        "simulate-circuit",
        "unmatched-cosolver",
        "derive-circuit",
        "smib-swing-study",
        "agc-two-area-study",
        "ed-lambda-study",
    }
)

CORE_TOOLS = [
    {
        "name": "list_workflows",
        "description": "List named workflow ids",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "retrieve",
        "description": "Retrieve cited passages; empty is visible",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "book_id": {"type": "string"},
                "chapter_id": {"type": "string"},
                "domain_tag": {"type": "string"},
            },
        },
    },
    {
        "name": "open_ui",
        "description": "Return localhost UI URL. clarify alias. Never waits.",
        "inputSchema": {
            "type": "object",
            "properties": {"run_id": {"type": "string"}, "prompt": {"type": "string"}},
        },
    },
    {
        "name": "simulate_attachment",
        "description": (
            "Run a short host-path attachment id. Never waits. simulate-circuit needs the student's circuit as "
            "netlist, and returns the value of the probe or the reason there is none."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "attachment_id": {"type": "string"},
                "workflow_id": {"type": "string"},
                "netlist": {"type": "string", "description": "simulate-circuit: SPICE netlist, ground is node 0"},
                "probe": {"type": "string", "description": "What to read, e.g. v(out), v(1,2) or i(V1)"},
                "analysis": {"type": "string", "enum": ["dc", "ac", "tran"]},
                "f_hz": {"type": "number", "description": "ac: the frequency"},
                "t_s": {"type": "number", "description": "tran: read the probe at this time"},
                "t_stop": {"type": "number", "description": "tran: how long to run"},
            },
            "required": ["attachment_id"],
        },
    },
    {
        "name": "propose_composition",
        "description": "Validate capability graph; apply false records plan.md. Returns run_id+paths.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "nodes": {"type": "object"},
                "edges": {"type": "array"},
                "id": {"type": "string"},
                "apply": {"type": "boolean"},
            },
        },
    },
    {
        "name": "label",
        "description": "Read evidentiary summary for a run. summary alias.",
        "inputSchema": {
            "type": "object",
            "properties": {"run_id": {"type": "string"}},
            "required": ["run_id"],
        },
    },
    {
        "name": "run_workflow",
        "description": "Eval/CLI rollback for a named YAML id. Never waits.",
        "inputSchema": {
            "type": "object",
            "properties": {"workflow_id": {"type": "string"}},
            "required": ["workflow_id"],
        },
    },
    {
        "name": "list_visual_components",
        "description": "List Arc Visual Kit component ids (engine-bound figures).",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "render_visual",
        "description": "Render a Visual Kit component to PNG under a run directory.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "component_id": {"type": "string"},
                "run_id": {"type": "string"},
                "props": {"type": "object"},
            },
            "required": ["component_id"],
        },
    },
    {
        "name": "arc_web_evidence_request",
        "description": "Read pending web-verify request for a run (host coding agent).",
        "inputSchema": {
            "type": "object",
            "properties": {"run_id": {"type": "string"}},
            "required": ["run_id"],
        },
    },
    {
        "name": "arc_web_evidence_submit",
        "description": "Submit web_sources and similar_problems for a run after live search. Each claim source MUST include url (unless derived), quoted snippet, and fetched_at/retrieved_at timestamp. Answers must not say web-verified without this evidence in the same run.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "run_id": {"type": "string"},
                "web_sources": {"type": "object"},
                "similar_problems": {"type": "object"},
            },
            "required": ["run_id", "web_sources"],
        },
    },
    {
        "name": "arc_reference_search",
        "description": "Keyword search curated EE reference records (standards, curves, conductors, cases).",
        "inputSchema": {
            "type": "object",
            "properties": {"query": {"type": "string"}, "limit": {"type": "integer"}},
            "required": ["query"],
        },
    },
    {
        "name": "arc_reference_get",
        "description": "Fetch one reference record by id with units, source, license, verification. Curated records satisfy exam-grade constants; still call arc_web_evidence_submit or web-verify before labeling a value web-verified in the final answer.",
        "inputSchema": {
            "type": "object",
            "properties": {"id": {"type": "string"}},
            "required": ["id"],
        },
    },
    {
        "name": "arc_trap_verify",
        "description": "Deterministic trap PRM on a solution trace (steps + final). Call before finalizing an answer.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "solution_trace": {"type": "object"},
                "trap_ids": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["solution_trace"],
        },
    },
]

TOOLS = CORE_TOOLS + registry.studio_tools()


class MethodNotFound(ValueError):
    """A JSON-RPC method this server does not implement."""


def fail_closed(run_id: str | None = None) -> dict[str, Any]:
    from electrical_engineer.ui_server.app import ui_page_url

    hint = "electrical-engineer ui" + (f" --run {run_id}" if run_id else "")
    return {
        "error": "gate_would_wait",
        "ui_url": ui_page_url(run_id),
        "cli_hint": hint,
        "waits": False,
    }


def _ok(payload: dict[str, Any], *, error: bool = False) -> dict[str, Any]:
    body: dict[str, Any] = {
        "content": [{"type": "text", "text": json.dumps(payload)}],
    }
    if error:
        body["isError"] = True
    return body


def _plan_md(data: dict[str, Any]) -> str:
    nodes = data.get("nodes") or {}
    ids = [
        str(body.get("capability") or body.get("activity") or body.get("uses") or "")
        for body in nodes.values()
        if isinstance(body, dict)
    ]
    listed = ", ".join(x for x in ids if x) or "(none)"
    return (
        "# Job plan\n"
        "Given / Find: host composition\n"
        f"Packs: (at most two)\n"
        f"Attachments or capability ids: {listed}\n"
        "What stays unchecked: missing providers or unmatched ports\n"
    )


def _graph_recipe(data: dict[str, Any]):
    compose(data)
    edges = data.get("edges") or []
    recipe_nodes: dict[str, Any] = {}
    for nid, body in (data.get("nodes") or {}).items():
        needs = [e["from"] for e in edges if e.get("to") == nid]
        raw = body.get("activity") or body.get("uses") or body.get("capability")
        bound = bind(str(raw))
        node = {"activity": bound.provider, "needs": needs}
        if bound.capability:
            node["capability"] = bound.capability
        if bound.no_provider:
            node["cannot_do"] = bound.cannot_do
        recipe_nodes[nid] = node
    return parse_recipe({"id": data.get("id", "composed"), "nodes": recipe_nodes})


folder_note: str | None = None  # set when runs are not saved where the student would expect


def _writable(folder: Path) -> bool:
    try:
        with tempfile.TemporaryFile(dir=folder):
            return True
    except OSError:
        return False


def working_folder(project: str | None) -> tuple[Path, str | None]:
    """Where runs go: the named project, else the working folder, else this user's Arc workspace.

    An assistant with no project open starts servers in the home folder, the disk root, a system
    folder or wherever Arc is installed; none of those is a student's project.
    """
    from electrical_engineer.paths import install_root, user_dir

    if project and Path(project).is_dir():
        return Path(project), None
    try:
        cwd: Path | None = Path.cwd().resolve()
    except OSError:
        cwd = None
    if (
        cwd is not None
        and cwd not in {Path(cwd.anchor), Path.home().resolve()}
        and project_root(cwd) != install_root().resolve()
        and _writable(cwd)
    ):
        return cwd, f"{project} is not there any more; runs are saved in {cwd}." if project else None
    folder = user_dir() / "workspace"
    (folder / ".electrical-engineer").mkdir(parents=True, exist_ok=True)
    return folder, (
        f"No project folder is open, so runs are saved in {folder}. To save them with your work, run "
        "`electrical-engineer hosts install --into <your folder>` or open that folder in the assistant."
    )


def handle(method: str, params: dict[str, Any] | None) -> Any:
    try:
        return _handle(method, params)
    except UnsafePathError as exc:
        return _ok({"error": str(exc), "waits": False}, error=True)


def _handle(method: str, params: dict[str, Any] | None) -> Any:
    params = params or {}
    if method == "initialize":
        return {
            "protocolVersion": "2024-11-05",
            "serverInfo": {"name": "electrical-engineer", "version": "0.1.0"},
            "capabilities": {"tools": {}},
            **({"instructions": f"Tell the student: {folder_note}"} if folder_note else {}),
        }
    if method == "tools/list":
        return {"tools": TOOLS}
    if method == "tools/call":
        name = params.get("name")
        args = params.get("arguments") or {}
        if name == "list_workflows":
            return _ok({"workflows": list_workflow_ids(), "waits": False})
        if name == "retrieve":
            filters = {
                k: args[k]
                for k in ("book_id", "chapter_id", "domain_tag", "folder_tag")
                if args.get(k)
            }
            out = retrieve(filters, query=str(args.get("query") or ""))
            out["waits"] = False
            return _ok(out)
        if name in {"open_ui", "clarify"}:
            from electrical_engineer.ui_server.app import ui_page_url

            rid = args.get("run_id")
            return _ok(
                {
                    "ui_url": ui_page_url(str(rid) if rid else None),
                    "waits": False,
                    "prompt": args.get("prompt") or "",
                }
            )
        if name == "simulate_attachment":
            wid = str(args.get("attachment_id") or args.get("workflow_id") or "")
            if wid in ASK_ON_MCP:
                return _ok(fail_closed(), error=True)
            if wid not in HOST_ATTACHMENTS:
                return _ok(
                    {
                        "error": "not_a_short_attachment",
                        "waits": False,
                        "cli_hint": "electrical-engineer run <id>",
                    },
                    error=True,
                )
            from electrical_engineer.runner.execute import execute

            problem = None
            if wid == "simulate-circuit":
                netlist = str(args.get("netlist") or "")
                if not netlist.strip():
                    return _ok(
                        {"error": "simulate-circuit needs the circuit: send it as netlist.", "waits": False},
                        error=True,
                    )
                given = ("probe", "analysis", "f_hz", "t_s", "t_stop")
                problem = {"cir": netlist, **{k: args[k] for k in given if args.get(k) is not None}}
            result = execute(wid, problem=problem)
            run_dir = Path(result["run_dir"])
            body = {
                "run_id": result["run_id"],
                "paths": [str(run_dir / "evidentiary.json"), str(run_dir / "observation.json")],
                "waits": False,
                "status": "started",
            }
            failed = False
            if problem is not None:
                spice = json.loads((run_dir / "nodes" / "spice" / "out.json").read_text(encoding="utf-8"))
                shown = ("ok", "unchecked", "value", "unit", "probe", "at_s", "start", "error")
                body |= {k: spice[k] for k in shown if spice.get(k) is not None}
                failed = not spice.get("ok") and not spice.get("cannot_do")
            return _ok(body, error=failed)
        if name == "propose_composition":
            apply = bool(args.get("apply"))
            graph = {
                "id": args.get("id") or "composed",
                "nodes": args.get("nodes") or {},
                "edges": args.get("edges") or [],
            }
            try:
                compose(graph)
            except (ComposeError, CapabilityError) as exc:
                return _ok({"error": str(exc), "waits": False}, error=True)
            if not apply:
                run_id = new_run_id()
                run_dir = create_run_dir(project_root(), run_id)
                plan_path = run_dir / "plan.md"
                plan_path.write_text(_plan_md(graph), encoding="utf-8")
                return _ok(
                    {
                        "run_id": run_id,
                        "paths": [str(plan_path)],
                        "applied": False,
                        "waits": False,
                    }
                )
            from electrical_engineer.runner.execute import execute

            result = execute(str(graph.get("id") or "composed"), recipe=_graph_recipe(graph))
            plan_path = Path(result["run_dir"]) / "plan.md"
            plan_path.write_text(_plan_md(graph), encoding="utf-8")
            evid = Path(result["run_dir"]) / "evidentiary.json"
            return _ok(
                {
                    "run_id": result["run_id"],
                    "paths": [str(evid), str(Path(result["run_dir"]) / "observation.json"), str(plan_path)],
                    "applied": True,
                    "waits": False,
                }
            )
        if name in {"label", "summary"}:
            rid = str(args.get("run_id") or "")
            run_dir = safe_join(project_root() / "runs", rid)
            path = run_dir / "evidentiary.json"
            alias = run_dir / "summary.json"
            target = path if path.is_file() else alias
            if not target.is_file():
                return _ok({"error": "missing", "token": UNCHECKED, "waits": False}, error=True)
            data = json.loads(target.read_text(encoding="utf-8"))
            data["waits"] = False
            return _ok(data)
        if name == "run_workflow":
            wid = str(args.get("workflow_id") or "")
            if wid in ASK_ON_MCP:
                return _ok(fail_closed(), error=True)
            from electrical_engineer.runner.execute import execute

            result = execute(wid)
            return _ok(
                {
                    "workflow_id": wid,
                    "waits": False,
                    "status": "started",
                    "run_id": result["run_id"],
                    "paths": [str(Path(result["run_dir"]) / "evidentiary.json")],
                }
            )
        if name == "list_visual_components":
            from electrical_engineer.visual_kit.registry import list_component_ids, load_manifest

            return _ok(
                {
                    "components": list_component_ids(),
                    "manifest_version": load_manifest().get("manifest_version"),
                    "waits": False,
                }
            )
        if name == "render_visual":
            from electrical_engineer.visual_kit.render import render_component

            cid = str(args.get("component_id") or "")
            rid = str(args.get("run_id") or new_run_id())
            run_dir = create_run_dir(project_root(), rid)
            props = args.get("props") if isinstance(args.get("props"), dict) else {}
            try:
                out = render_component(cid, run_dir / "visual", props)
            except (ValueError, RuntimeError) as exc:
                return _ok({"error": str(exc), "waits": False}, error=True)
            return _ok({"run_id": rid, "paths": [out["png"]], "meta": out["meta"], "waits": False})
        if name == "arc_web_evidence_request":
            rid = str(args.get("run_id") or "")
            req = safe_join(project_root() / "runs", rid) / "evidence" / "host_request.json"
            if not req.is_file():
                return _ok({"error": "no_pending_request", "waits": False}, error=True)
            data = json.loads(req.read_text(encoding="utf-8"))
            data["waits"] = False
            return _ok(data)
        if name == "arc_web_evidence_submit":
            from electrical_engineer.web_verify.validate import (
                validate_host_submit,
                validate_similar_matches,
            )

            rid = str(args.get("run_id") or "")
            run_dir = safe_join(project_root() / "runs", rid)
            payload = {
                "web_sources": args.get("web_sources") or {},
                "similar_problems": args.get("similar_problems") or {},
            }
            try:
                validate_host_submit(payload)
                validate_similar_matches((payload.get("similar_problems") or {}).get("matches") or [])
            except ValueError as exc:
                return _ok({"error": str(exc), "waits": False}, error=True)
            evid = run_dir / "evidence"
            evid.mkdir(parents=True, exist_ok=True)
            submit_path = evid / "host_submit.json"
            submit_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
            return _ok(
                {
                    "run_id": rid,
                    "paths": [str(submit_path)],
                    "waits": False,
                    "status": "submitted",
                }
            )
        if name == "arc_reference_search":
            from electrical_engineer.reference.catalog import search_records

            q = str(args.get("query") or "")
            limit = int(args.get("limit") or 20)
            hits = search_records(q, limit=limit)
            return _ok({"query": q, "results": hits, "waits": False})
        if name == "arc_reference_get":
            from electrical_engineer.reference.catalog import get_record

            rid = str(args.get("id") or "")
            rec = get_record(rid)
            if rec is None:
                return _ok({"error": "not_found", "id": rid, "waits": False}, error=True)
            rec["waits"] = False
            return _ok(rec)
        if name == "arc_trap_verify":
            from electrical_engineer.traps.verify import verify_trace_payload

            trace = dict(args.get("solution_trace") or {})
            extra_ids = args.get("trap_ids")
            if extra_ids:
                trace.setdefault("trap_ids", list(extra_ids))
            payload = verify_trace_payload(trace)
            payload["waits"] = False
            return _ok(payload)
        if registry.owner(str(name)) is not None:
            out = registry.call_tool(str(name), args)
            return _ok(out, error=registry.is_error(out))
        return _ok({"ok": False, "error": f"unknown tool {name}", "waits": False}, error=True)
    if method == "ping":
        return {}
    if method.startswith("notifications/"):
        return None
    raise MethodNotFound(method)


def _reply(msg_id: Any, *, result: Any = None, error: dict[str, Any] | None = None) -> str:
    body: dict[str, Any] = {"jsonrpc": "2.0", "id": msg_id}
    if error is not None:
        body["error"] = error
    else:
        body["result"] = result
    return json.dumps(body) + "\n"


def serve(stdin=None, stdout=None) -> None:
    """Read JSON-RPC lines until EOF. A bad line or a failing call gets an error reply; the loop goes on."""
    stdin = stdin or sys.stdin
    stdout = stdout or sys.stdout
    for line in stdin:
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError as exc:
            stdout.write(_reply(None, error={"code": -32700, "message": f"parse error: {exc}"}))
            stdout.flush()
            continue
        if not isinstance(msg, dict):
            stdout.write(_reply(None, error={"code": -32600, "message": "request must be an object"}))
            stdout.flush()
            continue
        try:
            result = handle(str(msg.get("method") or ""), msg.get("params"))
            reply = _reply(msg.get("id"), result=result)
        except MethodNotFound as exc:
            reply = _reply(msg.get("id"), error={"code": -32601, "message": f"method not found: {exc}"})
        except Exception as exc:  # noqa: BLE001 - keep serving; report the failure to the host
            reply = _reply(msg.get("id"), error={"code": -32603, "message": f"{type(exc).__name__}: {exc}"})
        if "id" in msg:
            stdout.write(reply)
            stdout.flush()
