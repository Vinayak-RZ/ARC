"""Accepting the simulated value updates the answer and logs the action."""

import json
from pathlib import Path

from electrical_engineer.collab import lab_meta
from electrical_engineer.collab.lab_verify import accept_simulated_lab


def test_accept_simulated_updates_answer_and_logs_it(tmp_path: Path) -> None:
    (tmp_path / "evidentiary.json").write_text(json.dumps({"value": 5.0}), encoding="utf-8")
    (tmp_path / "lab_verify.json").write_text(
        json.dumps({"derived": 5.0, "simulated": 4.0, "mismatch": True, "metrics": []}),
        encoding="utf-8",
    )
    lab_meta.ensure_lab_meta(tmp_path, kind="circuit")

    verify = accept_simulated_lab(tmp_path)

    assert verify["mismatch"] is False
    assert json.loads((tmp_path / "evidentiary.json").read_text(encoding="utf-8"))["value"] == 4.0
    meta = lab_meta.load_lab_meta(tmp_path)
    assert meta["lab_verify"] == {"mismatch": False, "derived": 4.0, "simulated": 4.0}
    assert meta["revision"] == 0
    [entry] = meta["op_log"]
    assert (entry["op"], entry["author"]) == ("accept_simulated", "human")
    assert entry["detail"] == {"target": "value", "before": 5.0, "after": 4.0}
