"""Vertical EE pack install, doctor, smoke contract."""

import json
import tomllib
from pathlib import Path

import pytest

from electrical_engineer import vertical_pack
from electrical_engineer.hosts_install import install as install_agents_only


def test_manifest_skills_include_b8_domains() -> None:
    manifest = vertical_pack.load_manifest()
    ids = {e["id"] for e in manifest["skills"]}
    for name in (
        "power",
        "control",
        "circuits",
        "machines",
        "power_electronics",
        "protection-standards",
        "web-verify",
        "reference",
    ):
        assert name in ids, name
    for skill in manifest["skills"]:
        if skill["id"] not in ids:
            continue
        if skill["id"] in {"psa-swing", "psa-agc", "psa-ed", "cross", "root"}:
            continue
        text = (vertical_pack.repo_root() / skill["path"]).read_text(encoding="utf-8")
        assert "unchecked" in text.lower() or "provenance" in text.lower(), skill["id"]


def test_install_pack_all_hosts(tmp_path: Path) -> None:
    written = vertical_pack.install_pack(tmp_path, host="all")
    assert len(written) > 36
    assert (tmp_path / ".cursor" / "mcp.json").is_file()
    assert (tmp_path / ".mcp.json").is_file()
    assert (tmp_path / ".codex" / "config.toml").is_file()
    assert (tmp_path / ".cursor" / "skills" / "arc-ee-protection-standards" / "SKILL.md").is_file()
    state = vertical_pack.state_path(tmp_path)
    assert state.is_file()
    data = json.loads(state.read_text(encoding="utf-8"))
    assert data["pack_id"] == "arc-ee-vertical"


def test_install_idempotent(tmp_path: Path) -> None:
    first = vertical_pack.install_pack(tmp_path, host="cursor")
    second = vertical_pack.install_pack(tmp_path, host="cursor")
    assert len(first) == len(second)
    assert (tmp_path / ".cursor" / "mcp.json").read_text(encoding="utf-8") == (
        tmp_path / ".cursor" / "mcp.json"
    ).read_text(encoding="utf-8")


def test_uninstall_reverses_install(tmp_path: Path) -> None:
    vertical_pack.install_pack(tmp_path, host="all")
    mcp = tmp_path / ".cursor" / "mcp.json"
    assert mcp.is_file()
    vertical_pack.uninstall_pack(tmp_path)
    assert not mcp.is_file()
    assert not vertical_pack.state_path(tmp_path).exists()
    assert not (tmp_path / ".cursor" / "agents" / "ee-circuits.md").exists()


def test_agents_only_install_unchanged(tmp_path: Path) -> None:
    written = install_agents_only(tmp_path, host="cursor")
    assert len(written) == 12
    assert not (tmp_path / ".cursor" / "mcp.json").exists()


def test_doctor_reports_engines() -> None:
    report = vertical_pack.doctor()
    assert report["pack_manifest"] is True
    assert "engines" in report
    assert report["mcp_stdio"]["ok"] is True
    assert report["mcp_stdio"]["tool_count"] >= 5


def test_smoke_contract_json() -> None:
    out = vertical_pack.smoke_contract()
    assert isinstance(out["pack_install_smoke"], bool)
    assert isinstance(out["matlab_optional"], bool)
    assert out["pack_install_smoke"] is True
    assert out["matlab_optional"] is True


def test_cli_hosts_smoke(capsys: pytest.CaptureFixture[str]) -> None:
    from electrical_engineer.cli import main

    assert main(["hosts", "smoke"]) == 0
    payload = json.loads(capsys.readouterr().out)
    assert payload == vertical_pack.smoke_contract()


JSON_BEFORE = {"mcpServers": {"mine": {"command": "x", "env": {"K": "é"}}}, "other": 1}
TOML_BEFORE = """# my settings
model = "o"

[mcp_servers.mine]
command = "x"
args = [
  "a", # why
]

[profiles.fast]
model = "m"
"""


def _student_folder(root: Path) -> Path:
    into = root / "my home work"
    (into / ".cursor").mkdir(parents=True)
    (into / ".codex").mkdir()
    for rel in (".cursor/mcp.json", ".mcp.json"):
        (into / rel).write_text(json.dumps(JSON_BEFORE), encoding="utf-8")
    (into / ".codex/config.toml").write_bytes(TOML_BEFORE.replace("\n", "\r\n").encode())
    return into


def _files(root: Path) -> dict[str, bytes]:
    return {str(p.relative_to(root)): p.read_bytes() for p in root.rglob("*") if p.is_file()}


def _toml(path: Path) -> dict:
    return tomllib.loads(path.read_text(encoding="utf-8"))


@pytest.fixture
def windows_exe(monkeypatch: pytest.MonkeyPatch) -> str:
    exe = "C:\\Users\\A Student\\Scripts\\electrical-engineer.exe"
    monkeypatch.setattr(vertical_pack.shutil, "which", lambda _name: exe)
    return exe


def test_install_merges_into_existing_settings(tmp_path: Path, windows_exe: str) -> None:
    into = _student_folder(tmp_path)
    before = _files(into)
    vertical_pack.install_pack(into, host="all")
    arc = {"command": windows_exe, "args": ["mcp"]}
    for rel in (".cursor/mcp.json", ".mcp.json"):
        data = json.loads((into / rel).read_text(encoding="utf-8"))
        assert data["other"] == 1
        assert data["mcpServers"] == {**JSON_BEFORE["mcpServers"], "electrical-engineer": arc}
    text = (into / ".codex/config.toml").read_text(encoding="utf-8")
    assert text.startswith(TOML_BEFORE)
    got, old = tomllib.loads(text), tomllib.loads(TOML_BEFORE)
    assert got["mcp_servers"].pop("electrical_engineer") == arc
    assert got == old
    for rel, data in before.items():
        assert (into / f"{rel}.arc-backup").read_bytes() == data

    after = _files(into)
    vertical_pack.install_pack(into, host="all")
    assert _files(into) == after


def test_install_without_the_command_writes_valid_toml(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(vertical_pack.shutil, "which", lambda _name: None)
    real = vertical_pack._mcp_command_block
    spaced = Path("C:\\Users\\A B\\ARC")
    monkeypatch.setattr(vertical_pack, "_mcp_command_block", lambda _root: real(spaced))
    for path in vertical_pack.install_pack(tmp_path, host="codex"):
        if path.suffix == ".toml":
            _toml(path)
    args = _toml(tmp_path / ".codex/config.toml")["mcp_servers"]["electrical_engineer"]["args"]
    assert args == ["run", "--directory", "C:\\Users\\A B\\ARC", "electrical-engineer", "mcp"]


def test_install_updates_an_older_arc_entry_and_keeps_its_extras(tmp_path: Path, windows_exe: str) -> None:
    path = tmp_path / ".codex" / "config.toml"
    path.parent.mkdir()
    path.write_text(
        '[ mcp_servers."electrical_engineer" ]\ncommand = "old"\nargs = [\n "a",\n "b"\n]\n'
        "startup_timeout_sec = 9\n# next\n[mcp_servers.electrical_engineer.env]\nK = \"v\"\n[a]\nb = 1",
        encoding="utf-8",
    )
    vertical_pack.install_pack(tmp_path, host="codex")
    want = {"command": windows_exe, "args": ["mcp"], "startup_timeout_sec": 9, "env": {"K": "v"}}
    assert _toml(path) == {"mcp_servers": {"electrical_engineer": want}, "a": {"b": 1}}
    assert "# next" in path.read_text(encoding="utf-8")


def test_install_repairs_the_broken_toml_arc_used_to_write(tmp_path: Path, windows_exe: str) -> None:
    path = tmp_path / ".codex" / "config.toml"
    path.parent.mkdir()
    path.write_text(
        '[mcp_servers.electrical_engineer]\ncommand = "uv"\n'
        'args = "run --directory C:\\Users\\A electrical-engineer mcp"\n',
        encoding="utf-8",
    )
    vertical_pack.install_pack(tmp_path, host="codex")
    assert _toml(path)["mcp_servers"]["electrical_engineer"]["command"] == windows_exe


@pytest.mark.parametrize(
    ("rel", "content"),
    [
        (".cursor/mcp.json", b'{"mcpServers": {'),
        (".mcp.json", b"[1]"),
        (".mcp.json", b'{"mcpServers": []}'),
        (".mcp.json", '{"a": 1}'.encode("utf-16")),
        (".codex/config.toml", b"model = "),
        (".codex/config.toml", b'mcp_servers = { mine = { command = "x" } }\n'),
    ],
)
def test_install_refuses_settings_it_cannot_merge(tmp_path: Path, rel: str, content: bytes) -> None:
    path = tmp_path / rel
    path.parent.mkdir(exist_ok=True)
    path.write_bytes(content)
    before = _files(tmp_path)
    with pytest.raises(ValueError, match="nothing was changed") as exc:
        vertical_pack.install_pack(tmp_path)
    assert path.name in str(exc.value)
    assert _files(tmp_path) == before


def test_install_backs_up_an_edited_skill_or_agent(tmp_path: Path) -> None:
    for rel in (".claude/agents/ee-circuits.md", ".claude/skills/arc-ee/SKILL.md"):
        path = tmp_path / rel
        path.parent.mkdir(parents=True)
        path.write_text("mine", encoding="utf-8")
    vertical_pack.install_pack(tmp_path, host="claude")
    for rel in (".claude/agents/ee-circuits.md", ".claude/skills/arc-ee/SKILL.md"):
        assert (tmp_path / rel).read_text(encoding="utf-8") != "mine"
        assert (tmp_path / f"{rel}.arc-backup").read_text(encoding="utf-8") == "mine"
