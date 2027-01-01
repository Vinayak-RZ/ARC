"""CLI command surface. Later nodes fill mcp/eval/ui/rag/memory bodies."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

from electrical_engineer import __version__

COMMANDS = (
    "run",
    "workflows",
    "mcp",
    "eval",
    "ui",
    "rag",
    "memory",
    "hosts",
    "control-studio",
    "digital-studio",
    "signals-studio",
    "studio",
    "lab",
    "circuit",
    "reference",
)


def _exit_with_parent() -> None:
    """Stop when the desktop shell goes away, even if it crashed: it holds the other end of stdin."""
    import threading

    # Keep a private copy of the pipe and give the process an empty stdin. On Windows a waiting read
    # blocks every other call on the same handle, and loading numpy makes one, so startup would hang.
    pipe = os.dup(0)
    empty = os.open(os.devnull, os.O_RDONLY)
    os.dup2(empty, 0)
    os.close(empty)
    if os.name == "nt":
        # Programs Arc starts are handed Windows' own idea of stdin, which dup2 does not always
        # move: it can still name the closed pipe, and then ngspice fails with WinError 6.
        import ctypes
        import msvcrt
        from ctypes import wintypes

        set_std_handle = ctypes.windll.kernel32.SetStdHandle
        set_std_handle.argtypes = [wintypes.DWORD, wintypes.HANDLE]
        set_std_handle(wintypes.DWORD(-10), msvcrt.get_osfhandle(0))  # -10: STD_INPUT_HANDLE

    def wait() -> None:
        while os.read(pipe, 1024):
            pass
        os._exit(0)

    threading.Thread(target=wait, name="arc-desktop-parent", daemon=True).start()


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="electrical-engineer")
    p.add_argument("--version", action="version", version=f"electrical-engineer {__version__}")
    sub = p.add_subparsers(dest="cmd")
    run = sub.add_parser("run")
    run.add_argument("workflow_id", nargs="?")
    run.add_argument("--allow-all", action="store_true")
    sub.add_parser("workflows")
    mcp = sub.add_parser("mcp")
    mcp.add_argument("--project", help="Folder to save runs in (default: the working folder)")
    ev = sub.add_parser("eval")
    ev.add_argument("--pack")
    ui = sub.add_parser("ui")
    ui.add_argument("--run")
    rag = sub.add_parser("rag")
    rag.add_argument("action", nargs="?", default="list")
    rag.add_argument("path", nargs="?")
    rag.add_argument("--book-id")
    rag.add_argument("--chapter-id")
    rag.add_argument("--folder-tag")
    rag.add_argument("--domain-tag")
    rag.add_argument("--licence-tag")
    rag.add_argument("--query", default="")
    rag.add_argument("--hops", type=int, default=1)
    mem = sub.add_parser("memory")
    mem.add_argument("action", nargs="?", default="list")
    ref = sub.add_parser("reference")
    ref_sub = ref.add_subparsers(dest="reference_cmd")
    ref_search = ref_sub.add_parser("search")
    ref_search.add_argument("query")
    ref_get = ref_sub.add_parser("get")
    ref_get.add_argument("record_id")
    ref_eng = ref_sub.add_parser("engine")
    ref_eng.add_argument("engine_name")
    ref_eng.add_argument("json_payload", nargs="?", default="{}")
    prov = sub.add_parser("provenance", help="Audit answer/notes files for false web-verified labels")
    prov_sub = prov.add_subparsers(dest="provenance_cmd")
    prov_audit = prov_sub.add_parser("audit")
    prov_audit.add_argument("path")
    prov_audit.add_argument("--run-dir")
    hosts = sub.add_parser("hosts")
    hsub = hosts.add_subparsers(dest="hosts_cmd")
    inst = hsub.add_parser("install")
    inst.add_argument("--into", required=True)
    inst.add_argument(
        "--host",
        default="all",
        choices=("all", "cursor", "codex", "claude"),
    )
    hsub.add_parser("uninstall", help="Remove vertical pack files listed in install state").add_argument(
        "--into", required=True
    )
    hsub.add_parser("doctor", help="Report engines and optional backends")
    smoke = hsub.add_parser("smoke", help="Install smoke + contract JSON for CI")
    smoke.add_argument("--into", default=None, help="Parent for the fresh test folder (default: the system temp folder)")
    cs = sub.add_parser("control-studio", help="Control Studio CLI (same model as UI/MCP)")
    cs.add_argument("action", nargs="?", default="create", choices=("create", "validate", "simulate", "analyze", "export"))
    cs.add_argument("--session", dest="session_id")
    cs.add_argument("--title", default="Control Studio")
    cs.add_argument("--out")
    ds = sub.add_parser("digital-studio", help="Digital Studio CLI (FSM / K-map)")
    ds.add_argument(
        "action",
        nargs="?",
        default="create",
        choices=("create", "validate", "simulate", "minimize", "export"),
    )
    ds.add_argument("--session", dest="session_id")
    ds.add_argument("--title", default="Digital Studio")
    ds.add_argument("--golden", default=None)
    ds.add_argument("--input-string", default="")
    ds.add_argument("--out")
    ss = sub.add_parser("signals-studio", help="Signals Studio: the same workspaces and readouts as the page and MCP")
    ss.add_argument(
        "action",
        nargs="?",
        default="get",
        choices=("get", "set", "example", "compute", "show", "reset", "undo", "redo", "export", "workspaces", "open", "note"),
    )
    ss.add_argument("--view", default=None)
    ss.add_argument("--params", default=None, help='JSON object of fields, e.g. \'{"f": 7, "fs": 10}\'')
    ss.add_argument("--example", default=None)
    ss.add_argument("--workspace", default=None, help="workspace name (default: the shared one)")
    ss.add_argument("--run", dest="run_id", default=None, help="open: a problem run's workspace")
    ss.add_argument("--text", default=None, help="note: the note's text")
    st = sub.add_parser(
        "studio",
        help="Any registered studio: list them, list a studio's tools, or call a tool (same result as over MCP)",
    )
    st.add_argument("action", choices=("list", "tools", "call"))
    st.add_argument("target", nargs="?", help="tools: a studio id; call: a tool name")
    st.add_argument("--args", dest="tool_args", default="{}", help="call: the tool's arguments as a JSON object")
    sy = sub.add_parser("syllabus", help="Run a syllabus studio simulator")
    from electrical_engineer.studio_kernel.simulators import KINDS as SIMULATOR_KINDS

    sy.add_argument("studio", choices=SIMULATOR_KINDS)
    sy.add_argument("--params", default="{}", help="JSON object of studio inputs")
    lab = sub.add_parser("lab", help="Shared lab artifacts on runs (circuit)")
    lab.add_argument(
        "action",
        nargs="?",
        default="get",
        choices=("get", "finish", "simulate", "open"),
    )
    lab.add_argument("--run", dest="run_id", required=False)
    lab.add_argument("--problem", default=None, help="JSON problem payload for finish")
    ci = sub.add_parser("circuit", help="Bring a circuit in from LTspice or ngspice")
    ci_sub = ci.add_subparsers(dest="circuit_cmd")
    imp = ci_sub.add_parser("import", help="Open a .cir, .net, .sp or .asc file in Circuit Studio")
    imp.add_argument("file")
    imp.add_argument("--run", action="store_true", help="Also run the file's own circuit on ngspice or LTspice")
    imp.add_argument("--json", action="store_true", help="Print the full result as JSON")
    return p


def _json_object(text: str, source: str) -> dict[str, Any]:
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ValueError(f"{source} is not valid JSON: {exc}") from None
    if not isinstance(data, dict):
        raise ValueError(f"{source} must be a JSON object")  # noqa: TRY004
    return data


def _problem_file() -> dict[str, Any] | None:
    path = Path("problem.json")
    return _json_object(path.read_text(encoding="utf-8-sig"), str(path)) if path.is_file() else None


def main(argv: list[str] | None = None) -> int:
    """Run one command. A failure is one plain line; set EE_DEBUG=1 for the traceback."""
    try:
        return _main(argv)
    except Exception as exc:
        if os.environ.get("EE_DEBUG"):
            raise
        text = str(exc)
        if isinstance(exc, OSError) and exc.strerror and exc.filename:
            text = f"{exc.filename}: {exc.strerror}"
        elif not isinstance(exc, (ValueError, OSError)):
            text = f"{type(exc).__name__}: {text}"
        print("error: " + " ".join(text.split()), file=sys.stderr)
        return 1


def _main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.cmd is None:
        parser.print_help()
        return 0
    if args.cmd == "run":
        from electrical_engineer.catalog import list_workflow_ids
        from electrical_engineer.runner.execute import execute

        problem = _problem_file()
        if not args.workflow_id:
            from electrical_engineer.router.classify import scores_from_text
            from electrical_engineer.router.hybrid import route

            text = ""
            if problem:
                text = str(
                    problem.get("task")
                    or problem.get("query")
                    or problem.get("kind")
                    or ""
                )
            decided = route(None, scores_from_text(text))
            if decided.kind == "ask":
                print("ask: ambiguous workflow; pass an explicit id", file=sys.stderr)
                return 2
            args.workflow_id = decided.recipe_id
        if args.workflow_id not in list_workflow_ids():
            print(
                f"unknown workflow {args.workflow_id!r}; list them with: electrical-engineer workflows",
                file=sys.stderr,
            )
            return 2
        out = execute(args.workflow_id, allow_all=args.allow_all, problem=problem)
        print(out["run_id"])
        print(json.dumps(out["summary"], indent=2))
        return 0
    if args.cmd == "mcp":
        from electrical_engineer.mcp import server

        folder, note = server.working_folder(args.project)
        os.chdir(folder)
        if note:
            print(note, file=sys.stderr)
        server.folder_note = note
        server.serve()
        return 0
    if args.cmd == "workflows":
        from electrical_engineer.catalog import list_workflow_ids

        print("\n".join(list_workflow_ids()) or "(none)")
        return 0
    if args.cmd == "memory":
        from electrical_engineer.memory.store import list_files, project_memory
        from electrical_engineer.runner.runs import project_root

        for p in list_files(project_memory(project_root())):
            print(p)
        return 0
    if args.cmd == "ui":
        import webbrowser

        import uvicorn

        from electrical_engineer.ui_server.app import (
            BIND_HOST,
            BIND_PORT,
            create_app,
            should_open_browser,
            ui_page_url,
        )

        if os.environ.get("ARC_DESKTOP_TOKEN"):
            _exit_with_parent()
        elif should_open_browser():
            webbrowser.open(ui_page_url(args.run))
        uvicorn.run(create_app(), host=BIND_HOST, port=BIND_PORT)
        return 0
    if args.cmd == "eval":
        from electrical_engineer.eval_runner.score import run_pack

        return run_pack(args.pack)
    if args.cmd == "rag":
        from electrical_engineer.rag.inventory import add_doc, listed_inventory, tag_doc
        from electrical_engineer.rag.retrieve import retrieve

        tags = {
            "book_id": getattr(args, "book_id", None),
            "chapter_id": getattr(args, "chapter_id", None),
            "folder_tag": getattr(args, "folder_tag", None),
            "domain_tag": getattr(args, "domain_tag", None),
            "licence_tag": getattr(args, "licence_tag", None),
        }
        if args.action == "list":
            print(json.dumps(listed_inventory(), indent=2))
            return 0
        if args.action == "add":
            if not args.path:
                print("rag add <path>", file=sys.stderr)
                return 2
            add_doc(args.path, tags=tags)
            print(args.path)
            return 0
        if args.action == "tag":
            if not args.path:
                print("rag tag <path>", file=sys.stderr)
                return 2
            if tag_doc(args.path, tags) is None:
                raise ValueError(f"{args.path} is not in the library; see: electrical-engineer rag list")
            return 0
        if args.action == "query":
            filters = {k: v for k, v in tags.items() if v}
            q = args.query or args.path or ""
            out = retrieve(filters, query=q, hops=args.hops)
            print(json.dumps(out, indent=2))
            return 0 if not out.get("empty") else 1
        print("rag list|add|tag|query", file=sys.stderr)
        return 2
    if args.cmd == "studio":
        return _studio_command(args)
    if args.cmd == "signals-studio":
        return _signals_studio_command(args)
    if args.cmd == "syllabus":
        from electrical_engineer.studio_kernel.mcp_tools import handle_tool

        params = _json_object(args.params, "--params")
        out = handle_tool("syllabus_simulate", {"studio": args.studio, "params": params})
        print(json.dumps(out, indent=2))
        return 1 if out.get("ok") is False else 0
    if args.cmd == "control-studio":
        from electrical_engineer.control_studio import analyze as cs_analyze
        from electrical_engineer.control_studio import session as cs_session
        from electrical_engineer.control_studio import simulate as cs_simulate
        from electrical_engineer.control_studio.validate import validate
        from electrical_engineer.runner.runs import project_root, safe_join
        from electrical_engineer.studio_kernel.session import write_export

        root = project_root()
        sid = args.session_id
        if args.action == "create":
            payload = cs_session.create_session(args.title, root)
            print(payload["session_id"])
            print(json.dumps(payload["diagram"], indent=2))
            return 0
        if not sid:
            print("--session required", file=sys.stderr)
            return 2
        payload = cs_session.load_session(sid, root)
        diagram = payload["diagram"]
        if args.action == "validate":
            print(json.dumps(validate(diagram), indent=2))
            return 0
        run_dir = safe_join(root / "runs", sid)
        if args.action == "simulate":
            print(json.dumps(cs_simulate.simulate(diagram, run_dir=run_dir), indent=2))
            return 0
        if args.action == "analyze":
            print(json.dumps(cs_analyze.analyze(diagram, run_dir=run_dir), indent=2))
            return 0
        if args.action == "export":
            dest = Path(args.out) if args.out else Path(f"{sid}.diagram.json")
            print(write_export(dest, diagram))
            return 0
        return 2
    if args.cmd == "digital-studio":
        from electrical_engineer.digital_studio import session as ds_session
        from electrical_engineer.digital_studio.minimize import minimize_diagram
        from electrical_engineer.digital_studio.simulate import simulate_sequence
        from electrical_engineer.digital_studio.validate import validate
        from electrical_engineer.runner.runs import project_root
        from electrical_engineer.studio_kernel.session import write_export

        root = project_root()
        sid = args.session_id
        if args.action == "create":
            payload = ds_session.create_session(args.title, root, golden=args.golden)
            print(payload["session_id"])
            print(json.dumps(payload["diagram"], indent=2))
            return 0
        if not sid:
            print("--session required", file=sys.stderr)
            return 2
        payload = ds_session.load_session(sid, root)
        diagram = payload["diagram"]
        if args.action == "validate":
            print(json.dumps(validate(diagram), indent=2))
            return 0
        if args.action == "simulate":
            inp = args.input_string or str(diagram.get("meta", {}).get("sim_example") or "")
            print(json.dumps(simulate_sequence(diagram, inp), indent=2))
            return 0
        if args.action == "minimize":
            print(json.dumps(minimize_diagram(diagram), indent=2))
            return 0
        if args.action == "export":
            dest = Path(args.out) if args.out else Path(f"{sid}.diagram.json")
            print(write_export(dest, diagram))
            return 0
        return 2
    if args.cmd == "lab":
        from electrical_engineer.circuit import mcp_lab
        from electrical_engineer.collab.workflow import finish_circuit_lab
        from electrical_engineer.runner.runs import (
            create_run_dir,
            new_run_id,
            project_root,
            safe_join,
        )

        prob = _json_object(args.problem, "--problem") if args.problem else {}
        root = project_root()
        rid = args.run_id or new_run_id()
        run_dir = safe_join(root / "runs", rid)
        if not run_dir.is_dir():
            create_run_dir(root, rid)
        if args.action == "get":
            out = mcp_lab.handle_tool("circuit_studio_get", {"run_id": rid})
            print(json.dumps(out, indent=2))
            return 0 if "error" not in out else 1
        if args.action == "finish":
            if not prob and (run_dir / "problem.json").is_file():
                saved = run_dir / "problem.json"
                prob = _json_object(saved.read_text(encoding="utf-8"), str(saved))
            if not prob:
                print("lab finish needs --problem or runs/<id>/problem.json", file=sys.stderr)
                return 2
            verify = finish_circuit_lab(run_dir, prob)
            print(json.dumps({"run_id": rid, "verify": verify}, indent=2))
            return 0 if verify.get("ok") else 1
        if args.action == "simulate":
            out = mcp_lab.handle_tool("circuit_studio_simulate", {"run_id": rid, "problem": prob})
            print(json.dumps(out, indent=2))
            return 0 if out.get("ok") else 1
        if args.action == "open":
            from electrical_engineer.collab.lab_meta import load_lab_meta, ui_lab_url

            meta = load_lab_meta(run_dir)
            if not meta:
                meta = {"kind": "circuit"}
            print(ui_lab_url(rid, meta))
            return 0
        return 2
    if args.cmd == "circuit":
        if args.circuit_cmd != "import":
            print("electrical-engineer circuit import FILE [--run] [--json]", file=sys.stderr)
            return 2
        return _circuit_import(args)
    if args.cmd == "provenance":
        from electrical_engineer.web_verify.validate import audit_markdown_provenance

        if args.provenance_cmd == "audit":
            run_dir = Path(args.run_dir) if args.run_dir else None
            text = Path(args.path).read_text(encoding="utf-8")
            try:
                audit_markdown_provenance(text, run_dir=run_dir)
            except ValueError as exc:
                print(str(exc), file=sys.stderr)
                return 2
            print(json.dumps({"ok": True, "path": args.path}, indent=2))
            return 0
        print("provenance audit <file>", file=sys.stderr)
        return 2
    if args.cmd == "reference":
        from electrical_engineer.reference.cli_handlers import cmd_engine, cmd_get, cmd_search

        if args.reference_cmd == "search":
            return cmd_search(args.query)
        if args.reference_cmd == "get":
            return cmd_get(args.record_id)
        if args.reference_cmd == "engine":
            payload = _json_object(args.json_payload or "{}", "the engine input")
            return cmd_engine(args.engine_name, payload)
        print("reference search|get|engine", file=sys.stderr)
        return 2
    if args.cmd == "hosts":
        from electrical_engineer import vertical_pack
        from electrical_engineer.hosts_install import BACKUP_MARK

        if args.hosts_cmd == "install":
            for path in vertical_pack.install_pack(Path(args.into), host=args.host):
                print(f"backup of the file above: {path}" if path.name.endswith(BACKUP_MARK) else path)
            return 0
        if args.hosts_cmd == "uninstall":
            removed, left, backups = vertical_pack.uninstall_pack(Path(args.into))
            for path in removed:
                print(path)
            for path in backups:
                print(f"settings kept, Arc's entry taken out; backup: {path}")
            for note in left:
                print(f"left alone: {note}", file=sys.stderr)
            return 0
        if args.hosts_cmd == "doctor":
            print(json.dumps(vertical_pack.doctor(), indent=2))
            return 0
        if args.hosts_cmd == "smoke":
            into = Path(args.into) if args.into else None
            print(json.dumps(vertical_pack.smoke_contract(into), indent=2))
            return 0
        print("electrical-engineer hosts install|uninstall|doctor|smoke", file=sys.stderr)
        return 2
    print(args.cmd)
    return 0


def _circuit_import(args) -> int:
    """`electrical-engineer circuit import FILE`: 0 when it was read (and run, if asked), 1 otherwise."""
    from electrical_engineer.circuit.import_run import import_to_run, read_file
    from electrical_engineer.circuit.spice_import import CircuitImportError
    from electrical_engineer.runner.runs import project_root

    for stream in (sys.stdout, sys.stderr):  # a part name may not fit a Windows console's code page
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")
    path = Path(args.file)
    try:
        out = import_to_run(read_file(path), path.name, root=project_root(), author="human", run=args.run)
    except CircuitImportError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    result = out.get("original_run")
    if args.json:
        print(json.dumps(out, indent=2))
        return 0 if result is None or result["ok"] else 1
    if out["complete"]:
        print(f"Imported {out['name']}: the drawing is the same circuit.")
    elif out.get("ui_url"):
        print(f"Imported {out['name']}, but the drawing is not the whole circuit:")
    else:
        print(f"Read {out['name']}, but Arc cannot draw it:")
    for item in out["issues"]:
        print(f"  line {item['line']}: {item['message']}" if item["line"] else f"  {item['message']}")
    if out["notes"]:
        print("Set aside:")
        for item in out["notes"]:
            print(f"  line {item['line']}, {item['name']}: {item['message']}")
    if out.get("ui_url"):
        print(f"Open it (with `electrical-engineer ui` running): {out['ui_url']}")
    print(f"Its own netlist: {out['paths'][0]}")
    if result is None:
        if out["runnable"]:
            print("Add --run to run that netlist on ngspice or LTspice.")
        return 0
    if not result["ok"]:
        print(f"Not run: {result['error']}", file=sys.stderr)
        if result.get("detail"):
            print(result["detail"], file=sys.stderr)
        return 1
    head = {"tran": "Highest value", "ac": "Largest size", "dc": "End of the sweep"}.get(result["analysis"], "Value")
    print(f"Run on {result['engine']}. {head} of each signal:")
    for row in result["rows"]:
        at = {"tran": " s", "ac": " Hz"}.get(result["analysis"], "")
        print(f"  {row['name']:<12} {row['value']:.6g} {row['unit']}" + (f"  at {row['at']:.4g}{at}" if "at" in row else ""))
    return 0


def _studio_command(args) -> int:
    """`electrical-engineer studio list | tools <id> | call <tool> --args JSON`, from the studio registry."""
    from electrical_engineer.studio_kernel import registry

    if args.action == "list":
        for s in registry.summaries():
            print(f"{s['id']:<10} {s['state']:<10} {s['tool_prefix']:<17} {len(s['tools']):>2} tools  {s['title']}")
        return 0
    if args.action == "tools":
        spec = registry.get(args.target or "")
        if spec is None:
            ids = ", ".join(s.id for s in registry.studios())
            print(f"unknown studio {args.target!r}; one of: {ids}", file=sys.stderr)
            return 2
        for tool in spec.tools:
            first = str(tool.get("description", "")).strip().splitlines()[0] if tool.get("description") else ""
            print(f"{tool['name']}: {first}")
        return 0
    if not args.target:
        print("studio call needs a tool name, e.g. studio call signals_studio_get_state", file=sys.stderr)
        return 2
    call_args = _json_object(args.tool_args, "--args")
    out = registry.call_tool(args.target, call_args)
    print(json.dumps(out, indent=2, default=str))
    return 1 if registry.is_error(out) else 0


def _signals_studio_command(args) -> int:
    """`electrical-engineer signals-studio <action>`: the Signals Studio MCP tools from a terminal."""
    import json

    from electrical_engineer.studio_kernel import registry

    tool = {
        "get": "get_state",
        "example": "load_example",
        "workspaces": "list_workspaces",
        "open": "open_workspace",
        "note": "add_note",
    }.get(args.action, args.action)
    call: dict = {}
    for key in ("view", "example", "workspace", "run_id", "text"):
        if getattr(args, key, None):
            call[key] = getattr(args, key)
    if args.params:
        try:
            call["params"] = json.loads(args.params)
        except json.JSONDecodeError as exc:
            print(f"--params is not JSON: {exc}", file=sys.stderr)
            return 2
    out = registry.call_tool(f"signals_studio_{tool}", call)
    print(json.dumps(out, indent=2, default=str))
    return 1 if registry.is_error(out) else 0


if __name__ == "__main__":
    sys.exit(main())
