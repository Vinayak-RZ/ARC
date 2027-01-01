#!/usr/bin/env python3
"""Freeze Arc's server into desktop/server-dist/arc-server/, so students need no Python.

Run it on the system you are building for, in a fresh virtual environment, after `npm run build`
in ui/. PyInstaller does not cross-compile.
"""

import json
import platform
import re
import shutil
import subprocess
import sys
import sysconfig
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


LICENCE_FILE = re.compile(r"(UN)?LICEN[CS]E|COPYING|COPYRIGHT|NOTICE", re.IGNORECASE)


def entry(name: str, version: str, licence: str, texts: list[Path], note: str = "") -> str:
    head = f"\n{'=' * 72}\n{name} {version}\nLicence: {licence}\n{note}"
    return "\n".join([head, *(t.read_text(encoding="utf-8", errors="replace") for t in texts)])


def licence_files(folder: Path) -> list[Path]:
    """Every licence file in a package, but not those of packages installed inside it."""
    return sorted(
        f
        for f in folder.rglob("*")
        if f.is_file()
        and LICENCE_FILE.match(f.name)
        and "node_modules" not in f.relative_to(folder).parts
        and "LIBERATION" not in f.name  # pdf.js's GPL fonts, which ui/vite.config.js leaves out
    )


def python_notices(names: list[str]) -> list[str]:
    parts = ["Python packages shipped inside Arc, each under its own licence.\n"]
    # PyInstaller is a build tool, but its bootloader is the program that gets shipped.
    for name in sorted([*names, "pyinstaller"], key=str.lower):
        try:
            dist = metadata.distribution(name)
        except metadata.PackageNotFoundError:
            continue  # only needed on another system
        info = dist.metadata
        licence = info.get("License-Expression") or info.get("License") or "see below"
        texts = [f.locate() for f in dist.files or [] if LICENCE_FILE.match(f.name)]
        parts.append(entry(info["Name"], dist.version, licence, texts))
    places = (Path(sys.base_prefix), Path(sysconfig.get_path("stdlib")))
    own = [p / "LICENSE.txt" for p in places if (p / "LICENSE.txt").is_file()]
    parts.append(entry("Python", platform.python_version(), "PSF-2.0", own[:1]))
    return parts


def javascript_notices(ui: Path) -> list[str]:
    """The packages Vite puts into ui/dist: what package.json needs at run time, and what those need.

    Left out: optional packages (pdf.js's Node canvas) and @types (no code).
    """
    lock = json.loads((ui / "package-lock.json").read_text(encoding="utf-8"))["packages"]
    parts = ["\n\nJavaScript packages and fonts shipped inside Arc's pages.\n"]
    for path, info in sorted(lock.items()):
        name = path.rpartition("node_modules/")[2]
        if not path or info.get("dev") or info.get("optional") or name.startswith("@types/"):
            continue
        if not (ui / path).is_dir():
            sys.exit(f"{path} is not installed: run `npm ci` in ui/ first")
        licence = info.get("license", "NOT STATED")
        parts.append(entry(name, info["version"], licence, licence_files(ui / path)))
    # Vite is a build tool, but it writes a few lines of its own (preloading) into the pages.
    vite = ui / "node_modules" / "vite" / "LICENSE.md"
    if vite.is_file():
        own = vite.read_text(encoding="utf-8").split("# Licenses of bundled dependencies")[0]
        parts.append(entry("vite", "(helper code)", "MIT", [], own))
    return parts


def rust_notices(meta: dict) -> list[str]:
    """The crates linked into the desktop program, from `cargo metadata` for this system.

    Build-only dependencies and procedural macros run in the compiler and are not linked.
    """
    packages = {p["id"]: p for p in meta["packages"]}
    nodes = {n["id"]: n for n in meta["resolve"]["nodes"]}
    seen: set[str] = set()
    todo = [meta["resolve"]["root"]]
    while todo:
        key = todo.pop()
        if key in seen or any("proc-macro" in t["kind"] for t in packages[key]["targets"]):
            continue
        seen.add(key)
        todo += [
            d["pkg"]
            for d in nodes[key]["deps"]
            if any(k["kind"] is None for k in d["dep_kinds"])  # None is a normal dependency
        ]
    seen.discard(meta["resolve"]["root"])
    parts = ["\n\nRust crates linked into the Arc desktop program.\n"]
    for p in sorted((packages[k] for k in seen), key=lambda p: (p["name"], p["version"])):
        texts = licence_files(Path(p["manifest_path"]).parent)
        note = f"Source: https://crates.io/crates/{p['name']}/{p['version']}\n"
        if not texts:
            note += "The crate ships no licence file.\n"
        licence = p.get("license") or ("see below" if p.get("license_file") else "NOT STATED")
        parts.append(entry(p["name"], p["version"], licence, texts, note))
    return parts


def cargo_metadata() -> dict:
    def out(*args: str) -> str:
        return subprocess.run(args, check=True, capture_output=True, encoding="utf-8").stdout

    host = re.search(r"^host: (.+)$", out("rustc", "-vV"), re.MULTILINE).group(1)
    manifest = str(ROOT / "desktop" / "src-tauri" / "Cargo.toml")
    return json.loads(
        out(
            "cargo",
            "metadata",
            "--format-version=1",
            f"--filter-platform={host}",
            f"--manifest-path={manifest}",
        )
    )


def write_notices(names: list[str], target: Path) -> None:
    """The licence of everything Arc ships: Python, JavaScript and Rust, as each package words it."""
    parts = [
        *python_notices(names),
        *javascript_notices(ROOT / "ui"),
        *rust_notices(cargo_metadata()),
    ]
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
        # On Linux and macOS these would pack GNU readline and gdbm (both GPL). The server reads
        # no terminal, and `dbm` has other backends.
        "--exclude-module=readline",
        "--exclude-module=_gdbm",
        # Matplotlib picks its renderer by name when a figure is saved.
        "--hidden-import=matplotlib.backends.backend_svg",
        "--hidden-import=matplotlib.backends.backend_agg",
        "--hidden-import=matplotlib.backends.backend_pdf",
    )
    write_notices(names, DIST / "arc-server" / "THIRD_PARTY_LICENSES.txt")


if __name__ == "__main__":
    main()
