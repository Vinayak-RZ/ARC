"""Signals Studio shared state: MCP tools, validation and the studio's HTTP routes."""

from __future__ import annotations

import json
import math
import re

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.mcp.server import handle
from electrical_engineer.signals_studio import state as state_mod
from electrical_engineer.signals_studio.mcp_tools import TOOL_NAMES, handle_tool
from electrical_engineer.signals_studio.schema import DEFAULTS
from electrical_engineer.ui_server.app import create_app


def call(root, name, **args):
    return handle_tool(name, args, root=root)


def test_get_state_starts_from_defaults(tmp_path):
    out = call(tmp_path, "signals_studio_get_state")
    assert out["revision"] == 1
    assert out["open_view"] == "convolution"
    assert out["views"]["series"] == DEFAULTS["series"]
    assert out["results"]["convolution"]["stale"] is False
    assert {r["id"] for r in out["results"]["convolution"]["readouts"]} == {"t", "y", "ax", "ay"}
    assert out["ui_url"].endswith("?view=studio&tab=signals&sv=convolution")


def test_set_changes_any_value_in_any_valid_range(tmp_path):
    # rect(t/7.5) * e^(−5t)u(t − 2): width beyond the slider, exponential given by its rate.
    out = call(
        tmp_path,
        "signals_studio_set",
        view="convolution",
        params={"x": {"width": 7.5}, "h": {"rate": 5, "shift": 2}, "t": 3.25},
    )
    assert "error" not in out, out
    conv = out["views"]["convolution"]
    assert conv["x"] == {**DEFAULTS["convolution"]["x"], "width": 7.5}
    assert conv["h"]["width"] == pytest.approx(0.2)
    assert conv["h"]["shift"] == 2
    assert conv["t"] == 3.25
    assert out["revision"] == 2
    assert set(out["changed"]) == {"x", "h", "t"}

    out = call(tmp_path, "signals_studio_set", view="laplace", params={"roots": [{"kind": "pole", "re": -120, "im": 75}], "gain": 1e4})
    assert out["open_view"] == "laplace"
    assert out["views"]["laplace"]["roots"] == [{"kind": "pole", "re": -120.0, "im": 75.0}]

    log = state_mod.load_state(tmp_path)["log"]
    assert [e["author"] for e in log] == ["agent", "agent"]
    assert log[-1]["opened"] == "laplace"


@pytest.mark.parametrize(
    ("view", "params", "message"),
    [
        ("convolution", {"x": {"width": 0}}, "above 0"),
        ("convolution", {"x": {"shape": "square"}}, "must be one of"),
        ("convolution", {"x_values": list(range(40))}, "at most 32"),
        ("series", {"N": 2.5}, "whole number"),
        ("series", {"N": 301}, "at most 300"),
        ("series", {"T": -1}, "above 0"),
        ("transform", {"fc": float("nan")}, "finite"),
        ("laplace", {"roots": [{"kind": "zero", "re": 0, "im": 0}]}, "at least one pole"),
        ("laplace", {"roots": [{"kind": "pole", "re": -1, "im": 0}, {"kind": "zero", "re": 0, "im": 1}]}, "no more zeros"),
        ("laplace", {"roots": [{"kind": "pole", "re": -1, "im": -2}]}, "at least 0"),
        ("sampling", {"fs": 0}, "above 0"),
        ("sampling", {"bogus": 1}, "has no field"),
        ("nowhere", {"f": 1}, "unknown view"),
    ],
)
def test_bad_values_are_refused_and_nothing_changes(tmp_path, view, params, message):
    out = call(tmp_path, "signals_studio_set", view=view, params=params)
    assert message in out["error"]
    assert state_mod.load_state(tmp_path)["revision"] == 1


def test_examples_show_and_reset(tmp_path):
    out = call(tmp_path, "signals_studio_load_example", view="transform", example="rect4_cos10t")
    t = out["views"]["transform"]
    assert t["signal"]["width"] == 4 and t["modulate"] is True
    assert t["fc"] == pytest.approx(10 / (2 * math.pi))
    assert out["open_view"] == "transform"

    bad = call(tmp_path, "signals_studio_load_example", view="sampling", example="nope")
    assert "sinc2_5t_under" in bad["examples"]["sampling"]

    out = call(tmp_path, "signals_studio_show", view="sampling", running=True)
    assert out["open_view"] == "sampling" and out["running"] is True

    out = call(tmp_path, "signals_studio_reset", view="transform")
    assert out["views"]["transform"] == DEFAULTS["transform"]
    assert out["running"] is False


def test_readouts_follow_every_change_with_no_browser(tmp_path):
    call(tmp_path, "signals_studio_set", view="sampling", params={"f": 3, "fs": 4})
    first = call(tmp_path, "signals_studio_get_state", view="sampling")["results"]["sampling"]
    alias = next(r for r in first["readouts"] if r["id"] == "alias")
    assert first["stale"] is False and alias["value"] == 1 and alias["status"] == "verified"

    call(tmp_path, "signals_studio_set", view="sampling", params={"fs": 20})
    second = call(tmp_path, "signals_studio_get_state", view="sampling")["results"]["sampling"]
    alias = next(r for r in second["readouts"] if r["id"] == "alias")
    assert second["revision"] == 3 and alias["value"] == 3 and alias["status"] == "verified"


def test_mcp_server_lists_and_routes_the_tools(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    listed = {t["name"] for t in handle("tools/list", {})["tools"]}
    assert TOOL_NAMES <= listed
    ok = handle("tools/call", {"name": "signals_studio_set", "arguments": {"view": "series", "params": {"N": 40}}})
    assert not ok.get("isError")
    assert json.loads(ok["content"][0]["text"])["views"]["series"]["N"] == 40
    bad = handle("tools/call", {"name": "signals_studio_set", "arguments": {"view": "series", "params": {"N": 0}}})
    assert bad.get("isError") is True


def test_studio_routes_share_the_same_state(tmp_path):
    client = TestClient(create_app(tmp_path))
    first = client.get("/api/signals/state").json()
    assert first["revision"] == 1

    # A student's edit, then an agent's: the studio sees both through the same document.
    r = client.put("/api/signals/state", json={"view": "series", "params": {"wave": "triangle", "N": 12}})
    assert r.status_code == 200 and r.json()["last_author"] == "human"
    call(tmp_path, "signals_studio_set", view="series", params={"N": 99})
    st = client.get("/api/signals/state", params={"since": 1}).json()
    assert st["revision"] == 3 and st["last_author"] == "agent"
    assert st["views"]["series"] == {**DEFAULTS["series"], "wave": "triangle", "N": 99}
    assert client.get("/api/signals/state", params={"since": 3}).json() == {"revision": 3, "unchanged": True}

    assert client.put("/api/signals/state", json={"view": "series", "params": {"N": -3}}).status_code == 400

    # The studio still posts what it computed; agents get server readouts either way.
    r = client.post("/api/signals/results", json={"view": "series", "revision": 3, "readouts": [{"id": "a0", "value": 0, "status": "verified"}]})
    assert r.status_code == 200
    assert call(tmp_path, "signals_studio_get_state", view="series")["results"]["series"]["source"] == "server"


# --- Typed signals and the Module 3–4 fields ---------------------------------------------

from electrical_engineer.signals_studio.expr import (
    ExprError,
    check_expr,
    compile_expr,
)


@pytest.mark.parametrize(
    ("text", "variable", "x", "want"),
    [
        ("exp(-2t)*u(t)", "t", 0.5, math.exp(-1)),
        ("exp(-2t)u(t)", "t", -1, 0.0),
        ("2sin(3t)", "t", 0.1, 2 * math.sin(0.3)),
        ("3(t+1)^2", "t", 1, 12.0),
        ("-t^2", "t", 3, -9.0),
        ("2^-1", "t", 0, 0.5),
        ("e^(-t/2)", "t", 2, math.exp(-1)),
        ("π·t²", "t", 2, 4 * math.pi),
        ("u(t)", "t", 0, 0.5),
        ("u(n)", "n", 0, 1.0),
        ("0.8^n*u(n)", "n", 2, 0.64),
        ("delta(n-2)", "n", 2, 1.0),
    ],
)
def test_typed_signals_evaluate_like_the_studio(text, variable, x, want):
    # The same cases as ui/src/studio-engine/signals/extras.test.js, so both parsers agree.
    assert compile_expr(text, variable)(x) == pytest.approx(want)


@pytest.mark.parametrize(
    ("text", "variable", "message"),
    [
        ("exp(-2x)", "t", 'Unknown name "x"'),
        ("sin t", "t", "sin needs brackets"),
        ("(t+1", "t", "never closed"),
        ("delta(t)", "t", "not a function you can draw"),
        ("__import__(1)", "t", "Unknown name"),
        ("t;1", "t", "can't read"),
        ("log(-1-t^2)", "t", "undefined everywhere"),
    ],
)
def test_typed_signals_refuse_with_the_studio_message(text, variable, message):
    with pytest.raises(ExprError, match="(?i)" + re.escape(message)):
        check_expr(text, variable)


def test_agent_can_type_its_own_signal(tmp_path):
    out = call(tmp_path, "signals_studio_set", view="convolution", params={"x": {"expr": "exp(-t)*u(t)"}, "h": {"expr": "3t*rect(t-0.5)"}})
    assert "error" not in out, out
    conv = out["views"]["convolution"]
    assert conv["x"]["shape"] == "custom" and conv["x"]["expr"] == "exp(-t)*u(t)"
    assert conv["h"]["shape"] == "custom"

    bad = call(tmp_path, "signals_studio_set", view="transform", params={"signal": {"expr": "exp(-2x)"}})
    assert 'transform.signal.expr: Unknown name "x"' in bad["error"]

    out = call(tmp_path, "signals_studio_set", view="series", params={"wave": "custom", "expr": "exp(-t/2)", "T": math.pi})
    assert out["views"]["series"]["expr"] == "exp(-t/2)"


def test_module_3_and_4_fields(tmp_path):
    ok = call(tmp_path, "signals_studio_set", view="series", params={"wave": "pulse_train", "duty": 0.25, "system": "lowpass", "cutoff": 2})
    assert "error" not in ok, ok
    assert "below 1" in call(tmp_path, "signals_studio_set", view="series", params={"duty": 1})["error"]
    ok = call(tmp_path, "signals_studio_set", view="sampling", params={"recon": "zoh", "anti_alias": True})
    assert ok["views"]["sampling"]["recon"] == "zoh"
    ok = call(tmp_path, "signals_studio_set", view="filters", params={"type": "bandpass", "W": 0.5, "f0": 4, "delay": 4, "length": 8, "taper": "hamming"})
    assert "error" not in ok, ok
    ok = call(tmp_path, "signals_studio_set", view="discrete", params={"expr": "cos(pi*n/4)", "periodic": True, "N0": 8})
    assert ok["views"]["discrete"]["N0"] == 8
    assert "above n0" in call(tmp_path, "signals_studio_set", view="discrete", params={"n0": 5, "n1": 2})["error"]
    assert "at most 400" in call(tmp_path, "signals_studio_set", view="discrete", params={"n0": 0, "n1": 1000})["error"]
    for view, names in (("series", "exp_half_period_pi"), ("filters", "truncated_causal"), ("discrete", "cos_pi_4"), ("convolution", "exp_t_conv_exp_2t")):
        assert "error" not in call(tmp_path, "signals_studio_load_example", view=view, example=names)
