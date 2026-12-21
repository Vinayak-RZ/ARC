import json
from pathlib import Path

from electrical_engineer.mcp.server import CORE_TOOLS, TOOLS, fail_closed, handle
from electrical_engineer.studio_kernel import registry


def test_core_verbs_stay_small_and_studios_come_from_the_registry() -> None:
    names = [t["name"] for t in TOOLS]
    # The always-on ACI verbs stay a short list; studio tools grow with the studio registry.
    assert 8 <= len(CORE_TOOLS) <= 20
    assert names == [t["name"] for t in CORE_TOOLS] + [t["name"] for t in registry.studio_tools()]
    assert len(names) == len(set(names))
    assert "control_studio_create_diagram" in names
    assert "arc_web_evidence_request" in names
    assert "arc_web_evidence_submit" in names
    assert "arc_reference_search" in names
    assert "arc_reference_get" in names
    assert "list_visual_components" in names
    assert "render_visual" in names
    assert "propose_composition" in names
    assert "simulate_attachment" in names
    assert "retrieve" in names
    listed = handle("tools/list", {})
    assert {t["name"] for t in listed["tools"]} == set(names)
    joined = " ".join(names)
    assert "matlab" not in joined.lower()
    assert "model_read" not in names
    assert "evaluate_matlab_code" not in names


def test_propose_composition_apply_false_records_plan(tmp_path, monkeypatch) -> None:
    monkeypatch.chdir(tmp_path)
    (tmp_path / "workflows").mkdir()
    raw = handle(
        "tools/call",
        {
            "name": "propose_composition",
            "arguments": {
                "apply": False,
                "nodes": {"n0": {"capability": "algebraic-check"}},
                "edges": [],
            },
        },
    )
    body = json.loads(raw["content"][0]["text"])
    assert raw.get("isError") is not True
    assert body["waits"] is False
    assert body["applied"] is False
    assert body["run_id"]
    assert any(p.endswith("plan.md") for p in body["paths"])
    assert "nodes" not in body
    text = Path(body["paths"][0]).read_text(encoding="utf-8")
    assert "algebraic-check" in text
    assert "5.0" not in text


def test_propose_unknown_id_rejected() -> None:
    raw = handle(
        "tools/call",
        {
            "name": "propose_composition",
            "arguments": {"nodes": {"n0": {"activity": "lookup_vout_guess"}}},
        },
    )
    assert raw.get("isError") is True
    body = json.loads(raw["content"][0]["text"])
    assert body["waits"] is False
    assert "unknown id" in body["error"]


def test_photo_simulate_fail_closed() -> None:
    raw = handle(
        "tools/call",
        {"name": "simulate_attachment", "arguments": {"attachment_id": "photo-to-netlist"}},
    )
    assert raw.get("isError") is True
    body = json.loads(raw["content"][0]["text"])
    assert body["waits"] is False
    assert "ui_url" in body
    assert fail_closed()["waits"] is False
