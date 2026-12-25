"""Vertical EE pack install, doctor, smoke contract."""

import json
import os
import tomllib
from pathlib import Path

import pytest

from electrical_engineer import vertical_pack
from electrical_engineer.hosts_install import install as install_agents_only


@pytest.fixture(autouse=True)
def home(tmp_path_factory: pytest.TempPathFactory, monkeypatch: pytest.MonkeyPatch) -> Path:
    folder = tmp_path_factory.mktemp("home")
    monkeypatch.setenv("HOME", str(folder))
    monkeypatch.setenv("USERPROFILE", str(folder))
    return folder


def _backups(home: Path) -> list[Path]:
    return sorted((home / ".local/share/electrical-engineer/backups").glob("*.arc-backup"))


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
    monkeypatch.setattr(vertical_pack, "find_program", lambda _name: exe)
    return exe


def test_install_merges_into_existing_settings(tmp_path: Path, windows_exe: str, home: Path) -> None:
    into = _student_folder(tmp_path)
    before = _files(into)
    vertical_pack.install_pack(into, host="all")
    arc = {"command": windows_exe, "args": ["mcp", "--project", str(into.resolve())]}
    for rel in (".cursor/mcp.json", ".mcp.json"):
        data = json.loads((into / rel).read_text(encoding="utf-8"))
        assert data["other"] == 1
        assert data["mcpServers"] == {**JSON_BEFORE["mcpServers"], "electrical-engineer": arc}
    text = (into / ".codex/config.toml").read_text(encoding="utf-8")
    assert text.startswith(TOML_BEFORE)
    got, old = tomllib.loads(text), tomllib.loads(TOML_BEFORE)
    assert got["mcp_servers"].pop("electrical_engineer") == arc
    assert got == old
    assert not list(into.rglob("*arc-backup*"))
    kept = _backups(home)
    assert sorted(p.read_bytes() for p in kept) == sorted(before.values())
    index = (kept[0].parent / "index.txt").read_text(encoding="utf-8")
    assert all("my-home-work" in p.name for p in kept)
    assert all(f"\t{into / rel}\n" in index for rel in before)
    assert (kept[0].parent / ".gitignore").read_text(encoding="utf-8") == "*\n"
    if os.name != "nt":
        assert kept[0].parent.stat().st_mode & 0o077 == 0
        assert all(p.stat().st_mode & 0o077 == 0 for p in kept)

    after = _files(into)
    vertical_pack.install_pack(into, host="all")
    assert _files(into) == after
    assert _backups(home) == kept


def test_install_without_the_command_writes_valid_toml(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(vertical_pack, "find_program", lambda _name: None)
    real = vertical_pack._mcp_command_block
    spaced = Path("C:\\Users\\A B\\ARC")
    monkeypatch.setattr(vertical_pack, "_mcp_command_block", lambda _root, into: real(spaced, into))
    for path in vertical_pack.install_pack(tmp_path, host="codex"):
        if path.suffix == ".toml":
            _toml(path)
    args = _toml(tmp_path / ".codex/config.toml")["mcp_servers"]["electrical_engineer"]["args"]
    project = str(tmp_path.resolve())
    assert args == ["run", "--project", str(Path("C:\\Users\\A B\\ARC")), "electrical-engineer", "mcp", "--project", project]


def test_install_updates_an_older_arc_entry_and_keeps_its_extras(tmp_path: Path, windows_exe: str) -> None:
    path = tmp_path / ".codex" / "config.toml"
    path.parent.mkdir()
    path.write_text(
        '[ mcp_servers."electrical_engineer" ]\ncommand = "old"\nargs = [\n "a",\n "b"\n]\n'
        "startup_timeout_sec = 9\n# next\n[mcp_servers.electrical_engineer.env]\nK = \"v\"\n[a]\nb = 1",
        encoding="utf-8",
    )
    vertical_pack.install_pack(tmp_path, host="codex")
    args = ["mcp", "--project", str(tmp_path.resolve())]
    want = {"command": windows_exe, "args": args, "startup_timeout_sec": 9, "env": {"K": "v"}}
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


def test_install_backs_up_an_edited_skill_or_agent(tmp_path: Path, home: Path) -> None:
    for rel in (".claude/agents/ee-circuits.md", ".claude/skills/arc-ee/SKILL.md"):
        path = tmp_path / rel
        path.parent.mkdir(parents=True)
        path.write_text("mine", encoding="utf-8")
    vertical_pack.install_pack(tmp_path, host="claude")
    for rel in (".claude/agents/ee-circuits.md", ".claude/skills/arc-ee/SKILL.md"):
        assert (tmp_path / rel).read_text(encoding="utf-8") != "mine"
    assert [p.read_text(encoding="utf-8") for p in _backups(home)] == ["mine", "mine"]


def test_uninstall_keeps_the_students_settings(tmp_path: Path, home: Path, capsys) -> None:
    from electrical_engineer.cli import main

    into = _student_folder(tmp_path)
    assert main(["hosts", "install", "--into", str(into)]) == 0
    printed = capsys.readouterr().out
    assert len(_backups(home)) == 3
    for backup in _backups(home):
        assert str(backup) in printed
        backup.unlink()  # uninstall must not need them
    assert main(["hosts", "uninstall", "--into", str(into)]) == 0
    out = capsys.readouterr()
    assert out.err == ""
    assert all(str(p) in out.out for p in _backups(home))
    for rel in (".cursor/mcp.json", ".mcp.json"):
        assert json.loads((into / rel).read_text(encoding="utf-8")) == JSON_BEFORE
    assert _toml(into / ".codex/config.toml") == tomllib.loads(TOML_BEFORE)


@pytest.mark.parametrize("old_state", [False, True])
def test_uninstall_only_removes_files_it_installed(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], old_state: bool
) -> None:
    from electrical_engineer.cli import main

    into = tmp_path / "hw"
    into.mkdir()
    vertical_pack.install_pack(into, host="cursor")
    outside = [tmp_path / "x.txt", tmp_path / "abs.txt", tmp_path / "ee-x.md"]
    essay = into / "essay.txt"
    for path in [*outside, essay]:
        path.write_text("keep", encoding="utf-8")
    edited = into / ".cursor" / "agents" / "ee-circuits.md"
    edited.write_text("my notes", encoding="utf-8")
    state = vertical_pack.state_path(into)
    data = json.loads(state.read_text(encoding="utf-8"))
    extra = ["../x.txt", str(outside[1]), ".cursor/agents/../../../ee-x.md", "essay.txt", 7]
    data["installed_paths"] += extra
    if old_state:
        del data["sha256"]
    else:
        data["sha256"] |= {str(p): vertical_pack._digest(essay) for p in extra}
    state.write_text(json.dumps(data), encoding="utf-8")

    assert main(["hosts", "uninstall", "--into", str(into)]) == 0
    err = capsys.readouterr().err
    for name in ("../x.txt", "abs.txt", "ee-x.md", "essay.txt", "ee-circuits.md (changed"):
        assert name in err
    assert err.count("left alone") == 6
    for path in [*outside, essay, edited]:
        assert path.is_file()
    assert set(_files(into)) == {"essay.txt", str(Path(".cursor/agents/ee-circuits.md"))}


def test_uninstall_does_not_follow_a_link_out_of_the_folder(tmp_path: Path) -> None:
    into, other = tmp_path / "hw", tmp_path / "other"
    vertical_pack.install_pack(into, host="cursor")
    (into / ".cursor").rename(other)
    try:
        (into / ".cursor").symlink_to(other, target_is_directory=True)
    except OSError:
        import _winapi

        _winapi.CreateJunction(str(other), str(into / ".cursor"))
    before = _files(other)
    removed, left, _ = vertical_pack.uninstall_pack(into)
    assert removed == []
    assert left and all("outside this folder" in note for note in left)
    assert _files(other) == before


def test_smoke_never_deletes_what_it_did_not_create(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.chdir(tmp_path)
    into = _student_folder(tmp_path)
    (into / "essay.txt").write_text("keep", encoding="utf-8")
    old_default = tmp_path / ".vertical-pack-smoke"
    old_default.mkdir()
    (old_default / "essay.txt").write_text("keep", encoding="utf-8")
    before = _files(tmp_path)
    assert vertical_pack.smoke_contract(into)["pack_install_smoke"] is True
    assert vertical_pack.smoke_contract()["pack_install_smoke"] is True
    assert _files(tmp_path) == before


def _link(link: Path, folder: Path) -> None:
    """A folder link that needs no special rights: a junction on Windows."""
    link.parent.mkdir(parents=True, exist_ok=True)
    if os.name == "nt":
        import _winapi

        _winapi.CreateJunction(str(folder), str(link))
    else:
        link.symlink_to(folder, target_is_directory=True)


@pytest.mark.parametrize("folder", [".cursor", ".claude/skills", ".codex", ".electrical-engineer"])
def test_install_does_not_write_through_a_link_out_of_the_folder(tmp_path: Path, folder: str) -> None:
    into, other = tmp_path / "hw", tmp_path / "other"
    other.mkdir()
    (other / "mcp.json").write_text("{}")
    _link(into / folder, other)
    with pytest.raises(ValueError, match="leads out of"):
        vertical_pack.install_pack(into)
    assert _files(other) == {"mcp.json": b"{}"}
    assert {p.name for p in into.rglob("*") if p.is_file()} <= {"mcp.json"}  # refused before the first write


def test_uninstall_does_not_follow_a_linked_state_folder(tmp_path: Path) -> None:
    into, other = tmp_path / "hw", tmp_path / "other"
    other.mkdir()
    (other / vertical_pack.STATE_NAME).write_text("{}")
    _link(into / vertical_pack.STATE_DIR, other)
    with pytest.raises(ValueError, match="leads out of"):
        vertical_pack.uninstall_pack(into)
    assert _files(other) == {vertical_pack.STATE_NAME: b"{}"}


def test_links_inside_the_folder_and_to_the_folder_still_work(tmp_path: Path, monkeypatch) -> None:
    real = tmp_path / "real"
    (real / "settings").mkdir(parents=True)
    _link(real / ".cursor", real / "settings")
    _link(tmp_path / "hw", real)
    monkeypatch.chdir(tmp_path)
    for into in (Path("hw"), Path("new"), tmp_path / "hw"):
        assert vertical_pack.install_pack(into)
        removed, left, _ = vertical_pack.uninstall_pack(into)
        assert removed and not left
        assert into.is_dir()
        assert not (into / ".mcp.json").exists()
