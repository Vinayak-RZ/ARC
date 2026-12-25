"""Third set of review cases: which networks, run folders and paths are accepted."""
from __future__ import annotations

import json
import os
from pathlib import Path

import pytest

from electrical_engineer import vertical_pack as vp
from electrical_engineer.engines.power_runner import run_power_study
from electrical_engineer.runner.runs import UnsafePathError, safe_join


def test_power_network_json_is_refused(tmp_path: Path) -> None:
    # A network is given as plain tables; network_json is refused.
    marker = tmp_path / "MARKER.txt"
    net = json.dumps({"_module": "io", "_class": "open", "_object": str(marker), "mode": "w"})
    out = run_power_study(tmp_path, {"network_json": net, "prompt": "x"})
    assert out.get("ok") is False
    assert not marker.exists()


def test_run_folder_with_link_leading_out_is_refused(tmp_path: Path) -> None:
    runs = tmp_path / "runs"
    (runs / "r1").mkdir(parents=True)
    outside = tmp_path / "outside"
    outside.mkdir()
    try:
        os.symlink(outside, runs / "r1" / "out", target_is_directory=True)
    except (OSError, NotImplementedError):
        pytest.skip("symlink not permitted on this host")
    with pytest.raises(UnsafePathError):
        safe_join(runs, "r1")
    # a clean run resolves normally
    (runs / "good").mkdir()
    assert safe_join(runs, "good").name == "good"


@pytest.mark.parametrize(
    "rel",
    [
        "../OUTSIDE.txt", "..\\OUTSIDE.txt", ".cursor/../../OUTSIDE.txt",
        "//127.0.0.1/share/x", "C:OUTSIDE.txt", "../OUTSIDE.txt ", "../OUTSIDE.txt.",
    ],
)
def test_uninstall_stays_in_the_target(tmp_path: Path, rel: str) -> None:
    target = tmp_path / "proj"
    (target / ".electrical-engineer").mkdir(parents=True)
    mine = tmp_path / "OUTSIDE.txt"
    mine.write_text("keep")
    vp.state_path(target).write_text(json.dumps({"installed_paths": [rel]}))
    removed, _left, _backups = vp.uninstall_pack(target)
    assert mine.is_file()
    assert removed == []


def test_uninstall_leaves_user_files_that_are_not_pack_files(tmp_path: Path) -> None:
    target = tmp_path / "proj"
    (target / ".cursor" / "agents").mkdir(parents=True)
    (target / ".electrical-engineer").mkdir(parents=True)
    user_settings = target / ".cursor" / "settings.json"
    user_settings.write_text("USER SETTINGS")
    not_mine = target / ".cursor" / "agents" / "ee-notmine.md"
    not_mine.write_text("user file that looks like a pack file")
    vp.state_path(target).write_text(
        json.dumps({"installed_paths": [".cursor/settings.json", ".cursor/agents/ee-notmine.md"]})
    )
    removed, _left, _backups = vp.uninstall_pack(target)
    assert user_settings.is_file()
    assert not_mine.is_file()
    assert removed == []
