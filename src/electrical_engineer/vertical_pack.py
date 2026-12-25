"""Installable Arc EE vertical pack: skills, MCP stubs, doctor, smoke contract."""

from __future__ import annotations

import hashlib
import json
import re
import tempfile
import tomllib
from collections.abc import Callable
from pathlib import Path
from typing import Any

from electrical_engineer.hosts_install import BACKUP_MARK, write_keeping_backup
from electrical_engineer.programs import find_program
from electrical_engineer.runner.runs import stay_inside

MANIFEST_REL = Path("hosts/pack/manifest.json")
STATE_NAME = "vertical-pack.json"
STATE_DIR = ".electrical-engineer"


def repo_root() -> Path:
    from electrical_engineer.paths import install_root

    root = install_root()
    if (root / MANIFEST_REL).is_file():
        return root
    raise FileNotFoundError("Arc repo root not found; set EE_REPO_ROOT")


def load_manifest() -> dict[str, Any]:
    return json.loads((repo_root() / MANIFEST_REL).read_text(encoding="utf-8"))


def _mcp_command_block(arc_root: Path, into: Path) -> dict[str, Any]:
    """How an assistant starts Arc. The project is named: not every assistant starts servers in it."""
    into = into.resolve()
    # Settings in the home folder serve every project, so they cannot name one.
    serve = ["mcp"] if into == Path.home().resolve() else ["mcp", "--project", str(into)]
    exe = find_program("electrical-engineer")
    if exe:
        return {"command": exe, "args": serve}
    # ponytail: homework may only have the checkout + uv
    return {
        "command": find_program("uv") or "uv",
        # uv's --project keeps the working folder; --directory would move into Arc's own.
        "args": ["run", "--project", str(arc_root), "electrical-engineer", *serve],
    }


MCP_FILES = {
    "cursor": Path(".cursor/mcp.json"),
    "claude": Path(".mcp.json"),
    "codex": Path(".codex/config.toml"),
}
_TOML_HEADER = r"\s*\[\s*(['\"]?)mcp_servers\1\s*\.\s*(['\"]?)electrical_engineer\2\s*"
# What Arc itself used to write for Codex: args as one string, not valid TOML on Windows.
_OLD_CODEX = re.compile(
    r'\[mcp_servers\.electrical_engineer\]\s*\ncommand = "[^\n]*"\s*\nargs = "[^\n]*"\s*'
)


class SettingsError(ValueError):
    """An assistant's settings file that Arc must leave as it is."""


def _parse_settings(path: Path, text: str, loads: Callable[[str], Any]) -> dict[str, Any]:
    try:
        data = loads(text)
    except ValueError as exc:
        raise SettingsError(
            f"{path} could not be read as {path.suffix[1:].upper()} ({exc}); "
            "nothing was changed. Fix or move that file, then run this again."
        ) from None
    if not isinstance(data, dict):
        raise SettingsError(f"{path} is not a settings object; nothing was changed.")
    return data


def _json_settings(path: Path, text: str, block: dict[str, Any] | None) -> str:
    """``text`` with Arc's server set to ``block`` (None removes it); all else is kept."""
    data = _parse_settings(path, text, json.loads) if text.strip() else {}
    servers = data.get("mcpServers", {})
    if not isinstance(servers, dict):
        raise SettingsError(f'"mcpServers" in {path} is not an object; nothing was changed.')
    name = "electrical-engineer"
    old = servers.get(name)
    if block is None:
        if name not in servers:
            return text
        servers = {k: v for k, v in servers.items() if k != name}
        data = {**data, "mcpServers": servers}
        if not servers and len(data) == 1:
            return ""
    else:
        new = {**(old if isinstance(old, dict) else {}), **block}
        if new == old:
            return text
        data = {**data, "mcpServers": {**servers, name: new}}
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


def _toml_statements(lines: list[str]) -> list[str]:
    """Group lines so a value that spans several lines is one entry. ``lines`` is valid TOML."""
    out: list[str] = []
    held = ""
    for line in lines:
        held += line
        try:
            tomllib.loads(held)
        except tomllib.TOMLDecodeError:
            continue
        out.append(held)
        held = ""
    return [*out, held] if held else out


def _toml_settings(path: Path, text: str, block: dict[str, Any] | None) -> str:
    """Like ``_json_settings`` for Codex, editing text so comments and order survive."""
    if _OLD_CODEX.fullmatch(text):
        text = ""
    data = _parse_settings(path, text.replace("\r\n", "\n"), tomllib.loads)
    name = "electrical_engineer"
    servers = data.get("mcp_servers", {})
    if not isinstance(servers, dict):
        raise SettingsError(f"mcp_servers in {path} is not a table; nothing was changed.")
    old = servers.get(name)
    if block is None and name not in servers:
        return text
    if block is not None and isinstance(old, dict) and {**old, **block} == old:
        return text
    # json.dumps output (quotes, backslashes, arrays of strings) is also valid TOML.
    ours = [f"{k} = {json.dumps(v, ensure_ascii=False)}\n" for k, v in (block or {}).items()]
    out: list[str] = []
    section = ""  # "arc": our table, "sub": a table under it
    placed = False
    for part in _toml_statements(text.replace("\r\n", "\n").splitlines(keepends=True)):
        if part.lstrip().startswith("["):
            section = ""
            if re.match(_TOML_HEADER + r"\]", part):
                section, placed = "arc", True
                if block is not None:
                    out += [part if part.endswith("\n") else part + "\n", *ours]
                    continue
            elif re.match(_TOML_HEADER + r"\.", part):
                section = "sub"
        if section and block is None and part.strip() and not part.lstrip().startswith("#"):
            continue
        if section == "arc" and re.match(r"\s*(['\"]?)(command|args)\1\s*=", part):
            continue
        out.append(part)
    if block is not None and not placed:
        if out:
            out[-1] = out[-1].rstrip("\n") + "\n\n"
        out += [f"[mcp_servers.{name}]\n", *ours]
    new = "".join(out)
    others = {k: v for k, v in servers.items() if k != name}
    if block is not None:
        others[name] = {**(old if isinstance(old, dict) else {}), **block}
    try:
        got = tomllib.loads(new)
    except tomllib.TOMLDecodeError:
        got = None
    if got is None or {**got, "mcp_servers": got.get("mcp_servers", {})} != {
        **data,
        "mcp_servers": others,
    }:
        raise SettingsError(
            f"{path} sets up MCP servers in a form Arc cannot edit safely; nothing was changed. "
            f"Edit [mcp_servers.{name}] in that file by hand."
        )
    return new.replace("\n", "\r\n") if "\r\n" in text else new


def _merged_mcp(into: Path, host: str, block: dict[str, Any] | None) -> tuple[Path, str]:
    """The settings file of ``host`` and the text it should have. Writes nothing."""
    path = stay_inside(into, into / MCP_FILES[host])
    text = ""
    if path.exists():
        try:
            text = path.read_bytes().decode("utf-8-sig")
        except UnicodeDecodeError:
            raise SettingsError(f"{path} is not UTF-8 text; nothing was changed.") from None
    edit = _toml_settings if host == "codex" else _json_settings
    return path, edit(path, text, block)


def skill_dest(host: str, into: Path, host_name: str) -> Path:
    if host == "cursor":
        return into / ".cursor" / "skills" / host_name / "SKILL.md"
    if host == "claude":
        return into / ".claude" / "skills" / host_name / "SKILL.md"
    return into / ".codex" / "skills" / host_name / "SKILL.md"


def install_skills(
    into: Path, host: str, arc_root: Path, manifest: dict[str, Any] | None = None
) -> list[Path]:
    manifest = manifest or load_manifest()
    written: list[Path] = []
    for entry in manifest["skills"]:
        src = arc_root / entry["path"]
        if not src.is_file():
            raise FileNotFoundError(f"pack skill missing: {src}")
        dest = skill_dest(host, into, entry["host_name"])
        written.extend(write_keeping_backup(dest, src.read_text(encoding="utf-8"), into))
    bench_src = arc_root / "hosts" / "pack" / "BENCHMARKS.md"
    if bench_src.is_file():
        if host == "cursor":
            bench_dest = into / ".cursor" / "skills" / "arc-ee-benchmarks" / "SKILL.md"
        elif host == "claude":
            bench_dest = into / ".claude" / "skills" / "arc-ee-benchmarks" / "SKILL.md"
        else:
            bench_dest = into / ".codex" / "skills" / "arc-ee-benchmarks" / "SKILL.md"
        written.extend(write_keeping_backup(bench_dest, bench_src.read_text(encoding="utf-8"), into))
    return written


def state_path(into: Path) -> Path:
    return into / STATE_DIR / STATE_NAME


def write_state(
    into: Path,
    arc_root: Path,
    hosts: tuple[str, ...],
    paths: list[str],
) -> Path:
    path = state_path(into)
    path.parent.mkdir(parents=True, exist_ok=True)
    body = {
        "pack_id": load_manifest().get("pack_id"),
        "version": load_manifest().get("version"),
        "arc_repo": str(arc_root),
        "hosts": list(hosts),
        "installed_paths": paths,
        "sha256": {rel: _digest(into / rel) for rel in paths if Path(rel) not in MCP_FILES.values()},
    }
    path.write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")
    return path


def install_pack(into: Path, host: str = "all") -> list[Path]:
    from electrical_engineer.hosts_install import HOSTS
    from electrical_engineer.hosts_install import install as install_agents

    target = Path(into)
    if not str(target):
        raise ValueError("--into is required")
    chosen = HOSTS if host == "all" else (host,)
    for name in chosen:
        if name not in HOSTS:
            raise ValueError(f"unknown host {name!r}")
    arc_root = repo_root()
    manifest = load_manifest()
    for path in (f"{STATE_DIR}/{STATE_NAME}", *(f".{name}/{sub}" for name in chosen for sub in ("agents", "skills"))):
        stay_inside(target, target / path)
    # Every settings file is merged before the first write, so a refusal leaves the folder alone.
    settings = [_merged_mcp(target, name, _mcp_command_block(arc_root, target)) for name in chosen]
    written: list[Path] = []
    written.extend(install_agents(target, host=host))
    for name in chosen:
        written.extend(install_skills(target, name, arc_root, manifest))
    for path, text in settings:
        written.extend(write_keeping_backup(path, text, target))
    rel_paths = [str(p.relative_to(target)) for p in written if not p.name.endswith(BACKUP_MARK)]
    written.append(write_state(target, arc_root, chosen, rel_paths))
    return written


# The only files install creates, besides the settings files it merges into.
_INSTALLED = re.compile(
    r"\.(cursor|claude|codex)/(agents/ee[-_][\w-]+\.(md|toml)|skills/arc-ee[\w-]*/SKILL\.md)"
)


def _digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def _current_digests(hosts: list[str]) -> dict[str, str]:
    """Digests of what this version installs, for a state file from before they were recorded."""
    from electrical_engineer.hosts_install import install as install_agents

    with tempfile.TemporaryDirectory(prefix="arc-pack-") as tmp:
        root = Path(tmp)
        out: dict[str, str] = {}
        for host in hosts:
            for path in [*install_agents(root, host=host), *install_skills(root, host, repo_root())]:
                out[path.relative_to(root).as_posix()] = _digest(path)
        return out


def uninstall_pack(into: Path) -> tuple[list[Path], list[str], list[Path]]:
    """Remove what install added. Returns (removed files, files left alone and why, backups made)."""
    target = Path(into)
    state = stay_inside(target, state_path(target))
    if not state.is_file():
        return [], [], []
    data = _parse_settings(state, state.read_text(encoding="utf-8"), json.loads)
    listed, recorded = data.get("installed_paths"), data.get("sha256")
    rels = [str(r).replace("\\", "/") for r in listed] if isinstance(listed, list) else []
    if isinstance(recorded, dict):
        digests = {str(k).replace("\\", "/"): v for k, v in recorded.items()}
    else:
        digests = _current_digests([h for h in MCP_FILES if any(r.startswith(f".{h}/") for r in rels)])
    inside = target.resolve()
    removed: list[Path] = []
    left: list[str] = []
    backups: list[Path] = []
    settings: list[tuple[Path, str]] = []
    remove: list[Path] = []
    for rel in rels:
        host = next((h for h, p in MCP_FILES.items() if p.as_posix() == rel), None)
        # The name is judged before the disk is touched.
        if host is None and not _INSTALLED.fullmatch(rel):
            left.append(f"{rel} (not a file Arc installs)")
            continue
        path = target / rel
        if not path.is_file():
            continue
        if not path.resolve().is_relative_to(inside):
            left.append(f"{rel} (leads outside this folder)")
        elif host is not None:
            # The settings file is the student's: take Arc's server out, keep the rest.
            settings.append(_merged_mcp(target, host, None))
        elif _digest(path) != digests.get(rel):
            left.append(f"{rel} (changed since it was installed)")
        else:
            remove.append(path)
    for path, text in settings:
        if text.strip():
            backups += write_keeping_backup(path, text, target)[1:]
        else:
            remove.append(path)
    for path in remove:
        path.unlink()
        removed.append(path)
        parent = path.parent
        if parent.name not in {".cursor", ".claude", ".codex"} and parent != target:
            try:
                parent.rmdir()
            except OSError:
                pass
    state.unlink()
    if state.parent.exists() and not any(state.parent.iterdir()):
        state.parent.rmdir()
    return removed, left, backups


def matlab_status() -> dict[str, Any]:
    from electrical_engineer.matlab_mcp import matlab_bin, simulink_extension

    bin_path = matlab_bin()
    present = bool(bin_path)
    message = "matlab-mcp-server available" if present else "matlab-mcp-server not on PATH (optional)"
    sim_ext = simulink_extension()
    from electrical_engineer.nodes.sim import run_matlab_if_present

    miss = run_matlab_if_present({"run_dir": str(Path.cwd())}, {})
    degraded_ok = bool(miss.get("unchecked")) and miss.get("ok") is not True
    if not present:
        message = str(miss.get("error") or message)
    return {
        "present": present,
        "binary": bin_path,
        "simulink_tools_json": sim_ext,
        "degrades_cleanly": degraded_ok,
        "host_message": message,
    }


def doctor() -> dict[str, Any]:
    from electrical_engineer.engines.control_runner import control_available
    from electrical_engineer.engines.power_runner import pandapower_available
    from electrical_engineer.engines.spice_runner import simulator_status
    from electrical_engineer.matlab_mcp import matlab_bin, simulink_extension

    manifest_ok = (repo_root() / MANIFEST_REL).is_file()
    mcp_probe = _probe_mcp_tools()
    spice = simulator_status()["backend"]
    return {
        "pack_manifest": manifest_ok,
        "engines": {
            "ngspice": spice == "ngspice",
            "ltspice": spice == "ltspice",
            "python_control": control_available(),
            "pandapower": pandapower_available(),
        },
        "matlab_mcp": {
            "binary": matlab_bin(),
            "simulink_extension": simulink_extension(),
        },
        "matlab_optional": matlab_status(),
        "mcp_stdio": mcp_probe,
    }


def _probe_mcp_tools() -> dict[str, Any]:
    try:
        from electrical_engineer.mcp.server import TOOLS

        names = [str(t.get("name")) for t in TOOLS if t.get("name")]
        return {"ok": True, "tool_count": len(names), "tools": names}
    except ImportError as exc:
        return {"ok": False, "error": str(exc)[:500]}


def smoke_contract(into: Path | None = None) -> dict[str, bool]:
    """Install and uninstall in a fresh folder (inside ``into`` when given); touch nothing else."""
    if into is not None:
        Path(into).mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="arc-smoke-", dir=into) as tmp:
        target = Path(tmp)
        try:
            pack_install_smoke = len(install_pack(target, host="all")) > 0
            for host, rel in MCP_FILES.items():
                assert (target / rel).is_file(), host
            assert (target / ".cursor/skills/arc-ee/SKILL.md").is_file()
            assert (target / ".cursor/skills/arc-ee-web-verify/SKILL.md").is_file()
            assert (target / ".cursor/agents/ee-circuits.md").is_file()
            removed, left, _backups = uninstall_pack(target)
            assert removed, "uninstall removed nothing"
            assert not left, left
            assert not state_path(target).exists()
        except (AssertionError, OSError, ValueError, FileNotFoundError):
            pack_install_smoke = False
    mat = matlab_status()
    matlab_optional = bool(mat.get("degrades_cleanly"))
    return {"pack_install_smoke": pack_install_smoke, "matlab_optional": matlab_optional}
