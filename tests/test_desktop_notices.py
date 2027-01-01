"""The licence file the desktop installers ship, and the release job that sends it out."""

import importlib.util
import json
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location("build", ROOT / "desktop" / "server" / "build.py")
build = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(build)


def put(folder: Path, name: str, text: str) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    (folder / name).write_text(text, encoding="utf-8")


def test_javascript_notices_cover_what_ships_and_nothing_else(tmp_path):
    lock = {
        "": {},
        "node_modules/shipped": {"version": "1.0.0", "license": "MIT"},
        "node_modules/silent": {"version": "2.0.0"},
        "node_modules/builder": {"version": "1.0.0", "dev": True},
        "node_modules/native": {"version": "1.0.0", "optional": True},
        "node_modules/@types/thing": {"version": "1.0.0"},
    }
    put(tmp_path, "package-lock.json", json.dumps({"packages": lock}))
    put(tmp_path / "node_modules" / "shipped", "LICENSE", "shipped text")
    put(tmp_path / "node_modules" / "shipped" / "fonts", "LICENSE_FONT", "font text")
    (tmp_path / "node_modules" / "silent").mkdir()

    text = "\n".join(build.javascript_notices(tmp_path))

    assert "shipped 1.0.0\nLicence: MIT" in text
    assert "shipped text" in text and "font text" in text
    assert "silent 2.0.0\nLicence: NOT STATED" in text
    assert not any(name in text for name in ("builder", "native", "thing"))


def test_rust_notices_leave_out_build_tools_and_macros(tmp_path):
    def package(name, kind="lib"):
        put(tmp_path / name, "LICENSE-MIT", f"{name} text")
        return {
            "id": name,
            "name": name,
            "version": "1.0.0",
            "license": "MIT",
            "targets": [{"kind": [kind]}],
            "manifest_path": str(tmp_path / name / "Cargo.toml"),
        }

    def node(name, **deps):
        return {
            "id": name,
            "deps": [{"pkg": d, "dep_kinds": [{"kind": k}]} for d, k in deps.items()],
        }

    meta = {
        "packages": [
            package("app", "bin"),
            package("linked"),
            package("deeper"),
            package("buildtool"),
            package("macro", "proc-macro"),
            package("macrohelper"),
        ],
        "resolve": {
            "root": "app",
            "nodes": [
                node("app", linked=None, buildtool="build", macro=None),
                node("linked", deeper=None),
                node("deeper"),
                node("buildtool"),
                node("macro", macrohelper=None),
                node("macrohelper"),
            ],
        },
    }

    text = "\n".join(build.rust_notices(meta))

    assert "linked text" in text and "deeper text" in text
    assert not any(f"{n} text" in text for n in ("app", "buildtool", "macro", "macrohelper"))


def test_only_a_run_started_by_hand_releases_and_only_a_draft():
    workflow = yaml.safe_load((ROOT / ".github/workflows/desktop.yml").read_text(encoding="utf-8"))
    release = workflow["jobs"]["release"]

    assert release["if"] == "github.event_name == 'workflow_dispatch' && inputs.version != ''"
    assert release["needs"] == "installer"
    assert release["permissions"] == {"contents": "write"}
    assert workflow["permissions"] == {"contents": "read"}
    assert "--draft" in release["steps"][-1]["run"]
    assert release["env"]["TAG"].startswith("desktop-v")
