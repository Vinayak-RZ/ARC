#!/usr/bin/env python3
"""Freeze Arc's server into desktop/server-dist/arc-server/, so students need no Python.

Run it on the system you are building for, in a fresh virtual environment, after `npm run build`
in ui/. PyInstaller does not cross-compile.
"""

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / "desktop" / "server-dist"
WORK = ROOT / "desktop" / "server-build"


def run(*args: str) -> None:
    subprocess.run([sys.executable, "-m", *args], cwd=ROOT, check=True)


def main() -> None:
    if not (ROOT / "ui" / "dist" / "assets").is_dir():
        sys.exit("ui/dist is not built: run `npm ci && npm run build` in ui/ first")
    # Not editable: the installed package carries workflows, hosts and the UI in `_bundle/`.
    run("pip", "install", ".[engines,rag]", "pyinstaller>=6.10")
    shutil.rmtree(DIST, ignore_errors=True)
    run(
        "PyInstaller",
        str(ROOT / "desktop" / "server" / "arc_server.py"),
        "--name=arc-server",
        "--onedir",
        "--noconfirm",
        f"--distpath={DIST}",
        f"--workpath={WORK}",
        f"--specpath={WORK}",
        # Studios and simulators are imported by name, and data files are read next to the code.
        "--collect-all=electrical_engineer",
        "--collect-all=pandapower",
        "--collect-all=schemdraw",
        "--collect-data=control",
        "--collect-submodules=uvicorn",
        # Matplotlib picks its renderer by name when a figure is saved.
        "--hidden-import=matplotlib.backends.backend_svg",
        "--hidden-import=matplotlib.backends.backend_agg",
        "--hidden-import=matplotlib.backends.backend_pdf",
    )


if __name__ == "__main__":
    main()
