"""MCP handlers for Digital Studio."""

from __future__ import annotations

from pathlib import Path

from electrical_engineer.digital_studio.mcp_tools import handle_tool


def test_mcp_create_validate_simulate(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(
        "electrical_engineer.digital_studio.session.project_root",
        lambda: tmp_path,
    )
    monkeypatch.setattr(
        "electrical_engineer.runner.runs.project_root",
        lambda: tmp_path,
    )

    created = handle_tool(
        "digital_studio_create",
        {"title": "Seq", "golden": "sequence_detector_101"},
    )
    assert created.get("session_id", "").startswith("ds-")
    assert created.get("waits") is False
    assert "ui_url" in created

    sid = created["session_id"]
    v = handle_tool("digital_studio_validate", {"session_id": sid})
    assert v.get("ok") is True

    sim = handle_tool("digital_studio_simulate", {"session_id": sid, "input_string": "1011"})
    assert sim.get("ok") is True
    assert sim.get("output_string") == "0010"
    assert sim.get("final_state") == "S1"
