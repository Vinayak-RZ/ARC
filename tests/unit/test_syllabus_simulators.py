"""Each syllabus simulator is its own module with KIND, PARAMS and run, and checks its inputs."""

from __future__ import annotations

import ast
import inspect

import pytest

from electrical_engineer.studio_kernel import simulators
from electrical_engineer.studio_kernel.mcp_tools import handle_tool


@pytest.mark.parametrize("kind", simulators.KINDS)
def test_every_simulator_runs_on_its_defaults(kind: str) -> None:
    out = simulators.run(kind, {"skip_svg": True})
    assert out.get("ok") is not False, out
    assert out.get("figures") or out.get("figure_svg") is not None or len(out) > 1


@pytest.mark.parametrize("kind", simulators.KINDS)
def test_params_declare_every_input_the_simulator_reads(kind: str) -> None:
    mod = simulators.module(kind)
    tree = ast.parse(inspect.getsource(mod))
    read = {
        n.args[0].value
        for n in ast.walk(tree)
        if isinstance(n, ast.Call)
        and isinstance(n.func, ast.Attribute)
        and n.func.attr == "get"
        and isinstance(n.func.value, ast.Name)
        and n.func.value.id in ("body", "p")
        and n.args
        and isinstance(n.args[0], ast.Constant)
        and isinstance(n.args[0].value, str)
    }
    declared = set(simulators.params_schema(kind)["properties"])
    assert read <= declared, f"{kind} reads undeclared params {sorted(read - declared)}"


def test_bad_inputs_are_errors_not_exceptions() -> None:
    assert simulators.run("dcdc", {"vin": "lots"})["error"] == "dcdc: vin must be number, not 'lots'"
    assert "buck" in simulators.run("dcdc", {"topology": "flyback"})["error"]  # the simulator's own message
    assert simulators.run("dcdc", {"vin": "", "skip_svg": True})["ok"] is True  # empty means default, as before
    assert simulators.run("nope", {})["ok"] is False
    assert simulators.run("dcdc", {"vin": "24", "skip_svg": True})["vo_v"] == pytest.approx(9.6)  # numeric strings still work
    assert handle_tool("syllabus_simulate", {"studio": "dcdc", "params": [1]})["ok"] is False


def test_tool_schema_lists_the_kinds_and_their_inputs() -> None:
    from electrical_engineer.studio_kernel.mcp_tools import TOOL_DEFS

    tool = TOOL_DEFS[0]
    assert tool["inputSchema"]["properties"]["studio"]["enum"] == list(simulators.KINDS)
    assert "- dcdc: topology=buck|boost|buck-boost, vin" in tool["description"]


def test_http_lists_schemas_and_rejects_bad_params(tmp_path) -> None:
    from fastapi.testclient import TestClient

    from electrical_engineer.ui_server.app import create_app

    client = TestClient(create_app(tmp_path))
    kinds = client.get("/api/syllabus").json()["kinds"]
    assert set(kinds) == set(simulators.KINDS) and "vin" in kinds["dcdc"]["properties"]
    bad = client.post("/api/syllabus/dcdc", json={"vin": "lots"})
    assert bad.status_code == 400 and "vin" in bad.json()["error"]
    assert client.post("/api/syllabus/meter", json={"skip_svg": True}).json()["ok"] is True
