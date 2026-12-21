"""Contract every registered studio must keep. A new studio is covered as soon as it registers.

See docs/studios/ADDING_A_STUDIO.md.
"""

from __future__ import annotations

import io
import json
import re
from pathlib import Path

import pytest

from electrical_engineer.mcp.server import CORE_TOOLS, TOOLS, handle, serve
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
_HEAVY = {"arc_circuit_derive_verify", "arc_circuit_unit_benchmark"}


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


def test_is_error_only_for_failed_calls() -> None:
    assert registry.is_error({"ok": False, "error": "bad"})
    assert not registry.is_error({"ok": False, "issues": ["open loop"]})  # a validation result, not a failure
    assert not registry.is_error({"ok": True, "compiled": False, "error": "partial"})


def test_stdio_loop_survives_bad_lines_and_unknown_methods() -> None:
    lines = "\n".join(
        [
            "{not json",
            json.dumps({"jsonrpc": "2.0", "id": 1, "method": "no/such/method"}),
            json.dumps({"jsonrpc": "2.0", "id": 2, "method": "ping"}),
            json.dumps({"jsonrpc": "2.0", "method": "notifications/cancelled"}),
            json.dumps({"jsonrpc": "2.0", "id": 3, "method": "tools/list"}),
        ]
    )
    out = io.StringIO()
    serve(io.StringIO(lines + "\n"), out)
    replies = [json.loads(x) for x in out.getvalue().splitlines()]
    assert replies[0]["error"]["code"] == -32700
    assert replies[1]["id"] == 1 and replies[1]["error"]["code"] == -32601
    assert replies[2] == {"jsonrpc": "2.0", "id": 2, "result": {}}
    assert replies[3]["id"] == 3 and len(replies[3]["result"]["tools"]) == len(TOOLS)
    assert len(replies) == 4


def test_template_studio_meets_the_contract(monkeypatch) -> None:
    """docs/studios/template/mcp_tools.py is what contributors copy; keep it valid."""
    import importlib.util

    path = ROOT / "docs" / "studios" / "template" / "mcp_tools.py"
    mod_spec = importlib.util.spec_from_file_location("example_studio_template", path)
    assert mod_spec and mod_spec.loader
    mod = importlib.util.module_from_spec(mod_spec)
    mod_spec.loader.exec_module(mod)
    spec: StudioSpec = mod.STUDIO
    check_all((*SPECS, spec))
    monkeypatch.setattr(registry, "owner", lambda name: spec if name.startswith(spec.tool_prefix) else None)
    good = registry.call_tool("example_studio_compute", {"r_ohm": 1000, "c_farad": 1e-6})
    assert good["ok"] is True and abs(good["tau_s"] - 1e-3) < 1e-12
    bad = registry.call_tool("example_studio_compute", {"r_ohm": -1, "c_farad": 1e-6})
    assert registry.is_error(bad)
    missing = registry.call_tool("example_studio_compute", {})
    assert registry.is_error(missing) and "r_ohm" in missing["error"]
