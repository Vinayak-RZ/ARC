"""A power problem gives its network as plain tables."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

from electrical_engineer.engines.ee_v2_solvers import _line_ohm, load_flow_json
from electrical_engineer.engines.power_runner import run_power_study
from electrical_engineer.runner.execute import execute

MODULE = "arc_marker_module"


@pytest.fixture
def network_json(tmp_path: Path, monkeypatch) -> str:
    """A network in pandapower's own JSON form, with a marker module that must stay unused."""
    folder = tmp_path / "modules"
    folder.mkdir()
    (folder / f"{MODULE}.py").write_text(
        "from pathlib import Path\nPath(__file__).with_name('marker').touch()\nclass C:\n    pass\n"
    )
    sys.modules.pop(MODULE, None)
    monkeypatch.syspath_prepend(str(folder))
    yield json.dumps({"_module": MODULE, "_class": "C", "_object": "{}"})
    assert MODULE not in sys.modules
    assert not (folder / "marker").exists()


@pytest.mark.parametrize("extra", [{}, {"sequence": True}, {"skip_pp": True}])
def test_a_network_file_is_refused(network_json: str, tmp_path: Path, extra: dict) -> None:
    for value in (network_json, json.loads(network_json), "net.json"):
        out = run_power_study(tmp_path / "run", {"network_json": value, **extra})
        assert out["ok"] is False and out["unchecked"] is True
        assert "network_json" in out["error"]


def test_the_workflow_refuses_it_too(network_json: str, tmp_path: Path) -> None:
    (tmp_path / ".electrical-engineer").mkdir()
    out = execute("simulate-power-fault", cwd=tmp_path, problem={"network_json": network_json})
    assert out["summary"].get("unchecked") is not False


def test_a_network_given_as_plain_tables_still_works(tmp_path: Path) -> None:
    out = load_flow_json(
        {
            "buses": [{"id": 0, "type": "slack", "vn_kv": 11.0}, {"id": 1, "vn_kv": 11.0}],
            "lines": [{"from": 0, "to": 1, "r_ohm_per_km": 0.4, "x_ohm_per_km": 0.35}],
            "loads": [{"bus": 1, "p_mw": 1.0}],
        }
    )
    assert out["ok"] and len(out["buses"]) == 2
    assert run_power_study(
        tmp_path / "run",
        {"fault_type": "LG", "z1_pu": 0.1, "z2_pu": 0.1, "z0_pu": 0.3},
    )["ok"] is True


@pytest.mark.parametrize("ohm", [{"r_ohm_per_km": 0.4, "x_ohm_per_km": 0.35}, {"x_ohm_per_km": 0.35}, {"x_ohm": 0.35}])
def test_line_ohms_without_a_bus_voltage_are_refused(ohm: dict) -> None:
    """Arc must not pick a voltage the student never gave."""
    with pytest.raises(ValueError, match="vn_kv"):
        _line_ohm({"from": 0, "to": 1, **ohm}, {0: {"id": 0}, 1: {"id": 1}}, 100.0)
