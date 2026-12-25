"""The MCP simulate_attachment tool runs the circuit it is given, and says so when it cannot."""

from __future__ import annotations

import json

import pytest

from electrical_engineer.engines import spice_runner as sr
from electrical_engineer.mcp.server import handle

DIVIDER = "* divider\nV1 in 0 10\nR1 in out 1k\nR2 out 0 3k\n.end\n"


@pytest.fixture()
def call(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)

    def run(**arguments):
        arguments = {"attachment_id": "simulate-circuit", **arguments}
        reply = handle("tools/call", {"name": "simulate_attachment", "arguments": arguments})
        return bool(reply.get("isError")), json.loads(reply["content"][0]["text"])

    return run


def test_schema_accepts_a_circuit() -> None:
    tool = next(t for t in handle("tools/list", {})["tools"] if t["name"] == "simulate_attachment")
    assert {"netlist", "probe", "analysis", "f_hz", "t_s", "t_stop"} <= set(tool["inputSchema"]["properties"])


@pytest.mark.parametrize("arguments", [{}, {"netlist": "  "}])
def test_no_circuit_is_an_error_not_a_number(call, arguments) -> None:
    is_error, body = call(**arguments)
    assert is_error and "netlist" in body["error"] and "value" not in body


def test_no_simulator_leaves_the_run_unchecked(call, monkeypatch) -> None:
    monkeypatch.setattr(sr, "spice_available", lambda: False)
    is_error, body = call(netlist=DIVIDER)
    assert not is_error and body["unchecked"] is True and "value" not in body


@pytest.mark.skipif(sr._ngspice_executable() is None, reason="ngspice is not installed")
def test_value_of_the_given_circuit(call) -> None:
    is_error, body = call(netlist=DIVIDER)
    assert not is_error and body["unchecked"] is False
    assert (body["value"], body["probe"]) == (pytest.approx(7.5), "v(out)")
    is_error, body = call(netlist=DIVIDER, probe="v(nope)")
    assert is_error and "v(nope)" in body["error"] and "value" not in body
