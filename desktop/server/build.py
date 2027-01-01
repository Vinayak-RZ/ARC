#!/usr/bin/env python3
"""Freeze Arc's server into desktop/server-dist/arc-server/, so students need no Python.

Run it on the system you are building for, in a fresh virtual environment, after `npm run build`
in ui/. PyInstaller does not cross-compile.
"""

import re
import shutil
import subprocess
import sys
from importlib import metadata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / "desktop" / "server-dist"
WORK = ROOT / "desktop" / "server-build"


def run(*args: str) -> None:
    subprocess.run([sys.executable, "-m", *args], cwd=ROOT, check=True)


def install() -> list[str]:
    """Install Arc at the versions in uv.lock, and return the names of what it needs."""
    pins = WORK / "requirements.txt"
    WORK.mkdir(parents=True, exist_ok=True)
    run("pip", "install", "uv", "pyinstaller>=6.10,<7")
    # PySpice is GPL and Arc never solves with it, so it stays out of what students download.
    run(
        "uv", "export", "--frozen", "--no-dev", "--no-emit-project", "--no-hashes",
        "--extra=engines", "--extra=rag", "--no-emit-package=pyspice", f"--output-file={pins}",
    )  # fmt: skip
    run("pip", "install", "-r", str(pins))
    # Not editable: the installed package carries workflows, hosts and the UI in `_bundle/`.
    run("pip", "install", "--no-deps", ".")
    return re.findall(r"^([A-Za-z0-9_.-]+)==", pins.read_text(encoding="utf-8"), re.MULTILINE)


def write_notices(names: list[str], target: Path) -> None:
    """The licence of every Python package in the server, as each package words it."""
    parts = ["Python packages shipped inside Arc, each under its own licence.\n"]
    for name in sorted(names, key=str.lower):
        try:
            dist = metadata.distribution(name)
        except metadata.PackageNotFoundError:
            continue  # only needed on another system
        info = dist.metadata
        licence = info.get("License-Expression") or info.get("License") or "see below"
        parts.append(f"\n{'=' * 72}\n{info['Name']} {dist.version}\nLicence: {licence}\n")
        for file in dist.files or []:
            if re.match(r"(LICEN[CS]E|COPYING|NOTICE)", file.name, re.IGNORECASE):
                parts.append(file.locate().read_text(encoding="utf-8", errors="replace"))
    target.write_text("\n".join(parts), encoding="utf-8")


def main() -> None:
    if not (ROOT / "ui" / "dist" / "assets").is_dir():
        sys.exit("ui/dist is not built: run `npm ci && npm run build` in ui/ first")
    names = install()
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
        "--exclude-module=PySpice",
        # Matplotlib picks its renderer by name when a figure is saved.
        "--hidden-import=matplotlib.backends.backend_svg",
        "--hidden-import=matplotlib.backends.backend_agg",
        "--hidden-import=matplotlib.backends.backend_pdf",
    )
    write_notices(names, DIST / "arc-server" / "THIRD_PARTY_LICENSES.txt")


if __name__ == "__main__":
    main()
