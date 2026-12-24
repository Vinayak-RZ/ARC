"""Contract every registered studio must keep. A new studio is covered as soon as it registers.

See docs/studios/ADDING_A_STUDIO.md.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from electrical_engineer.mcp.server import CORE_TOOLS, TOOLS, handle
from electrical_engineer.studio_kernel import registry
from electrical_engineer.studio_kernel.registry import (
    RegistryError,
    StudioSpec,
    check_all,
    check_spec,
)

ROOT = Path(__file__).resolve().parents[2]
SPECS = registry.studios()
STUDIO_TOOL_NAMES = [name for s in SPECS for name in s.tool_names]
# Tools that start a workflow or a subprocess when called; they still get the envelope checks
# with a missing argument, but not a blind empty call.
_HEAVY = {"circuit_studio_derive_verify", "circuit_studio_unit_benchmark"}


def _ui_tabs() -> set[str]:
    text = (ROOT / "ui" / "src" / "studio-engine" / "catalog.js").read_text(encoding="utf-8")
    return set(re.findall(r'tab:\s*"([a-z_-]+)"', text))


def _call(name: str, args: dict) -> tuple[dict, dict]:
    raw = handle("tools/call", {"name": name, "arguments": args})
    return raw, json.loads(raw["content"][0]["text"])


def test_registry_loads_every_studio_once() -> None:
    assert SPECS, "no studios registered"
    assert len({s.id for s in SPECS}) == len(SPECS)
    check_all(SPECS)


def test_server_lists_core_tools_then_every_studio_tool() -> None:
    names = [t["name"] for t in TOOLS]
    assert names == [t["name"] for t in CORE_TOOLS] + STUDIO_TOOL_NAMES
    assert len(names) == len(set(names))
    prefixes = tuple(s.tool_prefix for s in SPECS)
    clash = [t["name"] for t in CORE_TOOLS if t["name"].startswith(prefixes)]
    assert not clash, f"core tools must not use a studio prefix: {clash}"
    listed = handle("tools/list", {})["tools"]
    assert [t["name"] for t in listed] == names


@pytest.mark.parametrize("spec", SPECS, ids=lambda s: s.id)
def test_spec_is_well_formed(spec: StudioSpec) -> None:
    check_spec(spec)
    assert spec.state in registry.STATE_KINDS
    assert spec.summary, "say in one line what the studio is for"
    if spec.ui_tab is not None:
        assert spec.ui_tab in _ui_tabs(), f"ui_tab {spec.ui_tab!r} is not a tab in catalog.js"


@pytest.mark.parametrize("name", STUDIO_TOOL_NAMES)
def test_tool_answers_in_the_shared_envelope(name: str, tmp_path, monkeypatch) -> None:
    """Calling with no arguments must not raise: it returns a result or a clear error."""
    monkeypatch.chdir(tmp_path)
    (tmp_path / ".electrical-engineer").mkdir()
    if name in _HEAVY:
        pytest.skip("starts a workflow or subprocess; covered by its own tests")
    raw, body = _call(name, {})
    assert isinstance(body.get("ok"), bool), body
    assert isinstance(body.get("waits"), bool), body
    assert (raw.get("isError") is True) == registry.is_error(body)
    if body["ok"] is False and "error" in body:
        assert isinstance(body["error"], str) and body["error"]


@pytest.mark.parametrize("spec", SPECS, ids=lambda s: s.id)
def test_unknown_tool_in_a_studio_prefix_is_an_error(spec: StudioSpec) -> None:
    raw, body = _call(spec.tool_prefix + "no_such_tool", {})
    assert raw.get("isError") is True
    assert body["ok"] is False and "unknown tool" in body["error"]
    assert body["waits"] is False


SESSION_STUDIOS = [s for s in registry.studios() if s.state == "session"]


@pytest.mark.parametrize("spec", SESSION_STUDIOS, ids=[s.id for s in SESSION_STUDIOS])
def test_session_studios_round_trip_create_edit_undo_redo(spec: StudioSpec, tmp_path: Path) -> None:
    store = spec.sessions
    first = {"title": "Contract", "step": 1}
    created = store.create(first, author="human", target="blank", root=tmp_path)
    sid = created["session_id"]
    assert sid.startswith(store.prefix) and created["revision"] == 1
    edited = store.commit(sid, {"title": "Contract", "step": 2}, author="agent", op="edit", target="x", root=tmp_path)
    assert edited["revision"] == 2 and edited["can_undo"] and not edited["can_redo"]
    assert edited["presence"]["last_author"] == "agent"
    back = store.undo(sid, root=tmp_path)
    assert back["diagram"] == first and back["can_redo"]
    forward = store.redo(sid, root=tmp_path)
    assert forward["diagram"]["step"] == 2 and not forward["can_redo"]
    with pytest.raises(store.error, match="nothing to redo"):
        store.redo(sid, root=tmp_path)
    log = store.load(sid, root=tmp_path)["op_log"]
    assert [e["op"] for e in log] == ["create", "edit", "undo", "redo"]
    assert [e["author"] for e in log] == ["human", "agent", "human", "human"]
    assert any(item["session_id"] == sid for item in store.list(tmp_path))


def test_session_studio_needs_a_store() -> None:
    with pytest.raises(RegistryError, match="SessionStore"):
        check_spec(_spec(state="session"))


def _spec(**over) -> StudioSpec:
    base = {
        "id": "demo",
        "title": "Demo",
        "tool_prefix": "demo_studio_",
        "state": "stateless",
        "tools": ({"name": "demo_studio_run", "description": "Run.", "inputSchema": {"type": "object", "properties": {}}},),
        "handle": lambda name, args: {"value": 1},
        "summary": "demo",
    }
    base.update(over)
    return StudioSpec(**base)


@pytest.mark.parametrize(
    ("over", "message"),
    [
        ({"tool_prefix": "demo"}, "end with '_'"),
        ({"state": "global"}, "state must be one of"),
        ({"tools": ()}, "at least one tool"),
        (
            {"tools": ({"name": "other_run", "description": "x", "inputSchema": {"type": "object"}},)},
            "must start with",
        ),
        (
            {"tools": ({"name": "demo_studio_run", "description": "", "inputSchema": {"type": "object"}},)},
            "needs a description",
        ),
        (
            {"tools": ({"name": "demo_studio_run", "description": "x", "inputSchema": {"type": "string"}},)},
            "JSON Schema object",
        ),
        (
            {
                "tools": (
                    {
                        "name": "demo_studio_run",
                        "description": "x",
                        "inputSchema": {"type": "object", "properties": {}, "required": ["session_id"]},
                    },
                )
            },
            "undeclared",
        ),
    ],
)
def test_check_spec_rejects(over: dict, message: str) -> None:
    with pytest.raises(RegistryError, match=message):
        check_spec(_spec(**over))


def test_check_all_rejects_clashes() -> None:
    with pytest.raises(RegistryError, match="two studios use id"):
        other_tools = ({"name": "demo2_run", "description": "x", "inputSchema": {"type": "object"}},)
        check_all((_spec(), _spec(tool_prefix="demo2_", tools=other_tools)))
    with pytest.raises(RegistryError, match="overlap"):
        check_all((_spec(), _spec(id="demo_b", tool_prefix="demo_")))


def test_envelope_turns_raises_and_bad_results_into_errors(monkeypatch) -> None:
    def boom(name, args):
        if name == "demo_studio_key":
            return {"x": args["session_id"]}
        if name == "demo_studio_bug":
            raise RuntimeError("kaput")
        if name == "demo_studio_list":
            return [1, 2]
        return {"value": 1}

    tools = tuple(
        {"name": f"demo_studio_{n}", "description": n, "inputSchema": {"type": "object", "properties": {}}}
        for n in ("ok", "key", "bug", "list")
    )
    spec = _spec(tools=tools, handle=boom)
    monkeypatch.setattr(registry, "owner", lambda name: spec if name.startswith("demo_studio_") else None)

    ok = registry.call_tool("demo_studio_ok", {})
    assert ok == {"value": 1, "ok": True, "waits": False}
    key = registry.call_tool("demo_studio_key", {})
    assert key["ok"] is False and "session_id" in key["error"]
    bug = registry.call_tool("demo_studio_bug", {})
    assert bug["ok"] is False and "kaput" in bug["error"]
    lst = registry.call_tool("demo_studio_list", {})
    assert lst["ok"] is False and "not an object" in lst["error"]
    assert registry.call_tool("demo_studio_ok", "nope")["ok"] is False  # type: ignore[arg-type]


def test_is_error_whenever_there_is_an_error() -> None:
    assert registry.is_error({"ok": False, "error": "bad"})
    assert registry.is_error({"error": "unknown tool"})  # older handlers: no "ok", still an error
    assert not registry.is_error({"ok": False, "issues": ["open loop"]})  # a validation result, not a failure
    assert not registry.is_error({"ok": True, "result": 1})


def test_envelope_only_adds_fields() -> None:
    raw = {"error": "bad", "detail": 3}
    out = registry.envelope(raw)
    assert out == {"error": "bad", "detail": 3, "ok": False, "waits": False}
    assert registry.envelope({"ok": True, "waits": True}) == {"ok": True, "waits": True}


@pytest.fixture
def template(monkeypatch, tmp_path):
    """docs/studios/template/example_studio is what contributors copy; load it like a real studio."""
    import importlib
    import sys

    monkeypatch.syspath_prepend(str(ROOT / "docs" / "studios" / "template"))
    monkeypatch.chdir(tmp_path)  # its sessions are written under the project root (cwd)
    for name in [m for m in sys.modules if m.startswith("example_studio")]:
        monkeypatch.delitem(sys.modules, name)
    return importlib.import_module("example_studio.mcp_tools")


def test_template_studio_meets_the_contract(template, monkeypatch) -> None:
    spec: StudioSpec = template.STUDIO
    check_all((*SPECS, spec))
    monkeypatch.setattr(registry, "owner", lambda name: spec if name.startswith(spec.tool_prefix) else None)
    good = registry.call_tool("example_studio_compute", {"r_ohm": 1000, "c_farad": 1e-6})
    assert good["ok"] is True and abs(good["tau_s"] - 1e-3) < 1e-12
    assert registry.is_error(registry.call_tool("example_studio_compute", {"r_ohm": -1, "c_farad": 1e-6}))
    missing = registry.call_tool("example_studio_compute", {})
    assert registry.is_error(missing) and "r_ohm" in missing["error"]
    for tool in spec.tools:  # {} never raises
        assert "ok" in registry.call_tool(tool["name"], {})
    sid = registry.call_tool("example_studio_create", {"title": "RC"})["session_id"]
    assert registry.call_tool("example_studio_set", {"session_id": sid, "r_ohm": 2000})["diagram"]["r_ohm"] == 2000
    assert registry.call_tool("example_studio_compute", {"session_id": sid})["tau_s"] == pytest.approx(2e-3)
    assert registry.call_tool("example_studio_undo", {"session_id": sid})["diagram"]["r_ohm"] == 1000


def test_template_studio_sessions_routes_and_goldens(template, tmp_path) -> None:
    import importlib

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    spec: StudioSpec = template.STUDIO
    store = spec.sessions
    sid = store.create({"title": "T", "r_ohm": 1.0, "c_farad": 1.0}, author="human", target="blank", root=tmp_path)["session_id"]
    store.commit(sid, {"title": "T", "r_ohm": 2.0, "c_farad": 1.0}, author="agent", op="set", root=tmp_path)
    assert store.undo(sid, root=tmp_path)["diagram"]["r_ohm"] == 1.0
    module, func = spec.routes.split(":")
    app = FastAPI()
    getattr(importlib.import_module(module), func)(app, root=tmp_path)
    client = TestClient(app)
    created = client.post("/api/example-studio/sessions", json={}).json()
    assert client.put(f"/api/example-studio/sessions/{created['session_id']}", json={"c_farad": -1}).status_code == 400
    client.put(f"/api/example-studio/sessions/{created['session_id']}", json={"c_farad": 2e-6})
    assert client.get(f"/api/example-studio/sessions/{created['session_id']}/compute").json()["tau_s"] == pytest.approx(2e-3)
    goldens = importlib.import_module("example_studio.test_example_studio")
    for args in goldens.GOLDENS:
        goldens.test_rc_goldens(*args)
    goldens.test_bad_values_say_what_to_fix()


# --- The registry feeds the HTTP app, the CLI and the UI catalog ------------------------------


def test_studio_routes_resolve_and_the_app_mounts_them(tmp_path: Path) -> None:
    from fastapi.testclient import TestClient

    from electrical_engineer.ui_server.app import create_app

    named = {spec.id for spec, register in registry.route_registrars() if callable(register)}
    assert named == {s.id for s in registry.studios() if s.routes}
    assert {"control", "digital", "signals", "syllabus"} <= named
    client = TestClient(create_app(tmp_path))
    body = client.get("/api/studios").json()
    assert [s["id"] for s in body["studios"]] == [s.id for s in registry.studios()]
    assert all(s["tools"] and s["tool_prefix"] for s in body["studios"])
    # One route from each mounted studio answers.
    assert client.get("/api/control-studio/palette").status_code == 200
    assert client.get("/api/digital-studio/palette").status_code == 200
    assert client.get("/api/signals/state").status_code == 200


def test_bad_routes_name_is_refused() -> None:
    with pytest.raises(RegistryError, match="module:function"):
        check_spec(_spec(routes="no_colon_here"))


def test_every_ui_catalog_card_is_a_registered_studio_or_a_syllabus_kind() -> None:
    from electrical_engineer.studio_kernel.mcp_tools import KINDS

    text = (ROOT / "ui" / "src" / "studio-engine" / "catalog.js").read_text(encoding="utf-8")
    tabs = set(re.findall(r'tab:\s*"([^"]+)"', text))
    known = {s.ui_tab for s in registry.studios() if s.ui_tab} | set(KINDS)
    assert tabs and tabs <= known, f"catalog cards with no studio behind them: {sorted(tabs - known)}"


def test_cli_lists_and_calls_registered_studios(tmp_path: Path, monkeypatch, capsys) -> None:
    from electrical_engineer.cli import main

    monkeypatch.chdir(tmp_path)
    assert main(["studio", "list"]) == 0
    listed = capsys.readouterr().out
    assert all(s.id in listed for s in registry.studios())
    assert main(["studio", "tools", "signals"]) == 0
    assert "signals_studio_get_state" in capsys.readouterr().out
    assert main(["studio", "call", "syllabus_simulate", "--args", '{"studio": "meter", "params": {}}']) == 0
    assert json.loads(capsys.readouterr().out)["ok"] is True
    assert main(["studio", "call", "nope_tool"]) == 1
    assert main(["studio", "tools", "nope"]) == 2


def test_stdio_loop_survives_bad_lines_and_unknown_methods() -> None:
    import io

    from electrical_engineer.mcp.server import serve

    lines = "\n".join(
        [
            "{not json",
            "[1, 2]",
            json.dumps({"jsonrpc": "2.0", "id": 1, "method": "no/such/method"}),
            json.dumps({"jsonrpc": "2.0", "id": 2, "method": "ping"}),
            json.dumps({"jsonrpc": "2.0", "method": "notifications/cancelled"}),
            json.dumps({"jsonrpc": "2.0", "id": 3, "method": "tools/list"}),
            json.dumps({"jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": {"name": "control_studio_validate"}}),
        ]
    )
    out = io.StringIO()
    serve(io.StringIO(lines + "\n"), out)
    replies = [json.loads(x) for x in out.getvalue().splitlines()]
    assert replies[0]["error"]["code"] == -32700
    assert replies[1]["error"]["code"] == -32600
    assert replies[2]["id"] == 1 and replies[2]["error"]["code"] == -32601
    assert replies[3] == {"jsonrpc": "2.0", "id": 2, "result": {}}
    assert replies[4]["id"] == 3 and len(replies[4]["result"]["tools"]) == len(TOOLS)
    assert replies[5]["id"] == 4 and replies[5]["result"]["isError"] is True  # missing session_id: a result, not a crash
    assert len(replies) == 6


@pytest.mark.parametrize(
    ("old", "new"),
    [(old, new) for s in registry.studios() for old, new in s.aliases.items()],
)
def test_old_tool_names_still_route_and_say_they_were_renamed(old: str, new: str) -> None:
    assert old not in {t["name"] for t in TOOLS}  # not listed
    assert registry.current_name(old) == new
    if new in _HEAVY:
        return
    out = registry.call_tool(old, {"run_id": "nope-run"} if "finish" not in new else {})
    assert out["renamed"] == {"from": old, "to": new, "note": "the old name works until the next release"}


def test_prefix_must_start_with_the_studio_id() -> None:
    with pytest.raises(RegistryError, match="start with the studio id"):
        check_spec(_spec(tool_prefix="other_", tools=({"name": "other_run", "description": "x", "inputSchema": {"type": "object"}},)))


def test_alias_must_point_at_a_tool() -> None:
    with pytest.raises(RegistryError, match="not one of its tools"):
        check_spec(_spec(aliases={"old_run": "demo_studio_missing"}))
