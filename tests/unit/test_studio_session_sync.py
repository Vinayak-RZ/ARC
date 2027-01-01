"""Two writers on one studio session, and an open page that hears about both."""

import asyncio
import json
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

import pytest

from electrical_engineer.control_studio import mcp_tools as control_tools
from electrical_engineer.control_studio import session as control
from electrical_engineer.digital_studio import mcp_tools as digital_tools
from electrical_engineer.digital_studio import session as digital
from electrical_engineer.signals_studio import state as signals
from electrical_engineer.studio_kernel import session as kernel
from electrical_engineer.ui_server import studio_events

SRC = str(Path(kernel.__file__).resolve().parents[2])

_NOTES = """
import sys
from pathlib import Path
from electrical_engineer.control_studio.session import add_note
for i in range(int(sys.argv[4])):
    add_note(sys.argv[2], "G", f"{sys.argv[3]}{i}", author="agent", root=Path(sys.argv[1]))
"""
_AGENT = """
import sys
import electrical_engineer.ui_server.app
from electrical_engineer.control_studio.mcp_tools import handle_tool as control
from electrical_engineer.digital_studio.mcp_tools import handle_tool as digital
print("ready", flush=True)
sys.stdin.readline()
for i in range(7):
    for out in (
        control("control_studio_add_block", {"session_id": sys.argv[1], "block_id": f"{sys.argv[3]}{i}", "type": "gain"}),
        digital("digital_studio_add_state", {"session_id": sys.argv[2], "state_id": f"{sys.argv[3]}{i}"}),
    ):
        assert "error" not in out, out
"""
_HOLD = """
import sys, time
from pathlib import Path
from electrical_engineer.control_studio.session import STORE
with STORE.lock(Path(sys.argv[1])):
    print("held", flush=True)
    time.sleep(60)
"""


def _python(code: str, *args: object, **kw) -> subprocess.Popen:
    return subprocess.Popen(
        [sys.executable, "-c", code, *map(str, args)], text=True, env={**os.environ, "PYTHONPATH": SRC}, **kw
    )


def _control_notes(sid: str, root: Path) -> list[dict]:
    return control.load_session(sid, root)["diagram"]["notes"]


def test_two_threads_lose_no_note(tmp_path: Path) -> None:
    sid = control.create_session("T", tmp_path)["session_id"]
    errors: list[Exception] = []

    def work(who: str) -> None:
        try:
            for i in range(20):
                control.add_note(sid, "G", f"{who}{i}", root=tmp_path)
                signals.add_note(f"{who}{i}", author="human", root=tmp_path)
        except Exception as exc:  # noqa: BLE001 - a thread's error must fail the test
            errors.append(exc)

    threads = [threading.Thread(target=work, args=(who,)) for who in "ab"]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert not errors
    wanted = {f"{who}{i}" for who in "ab" for i in range(20)}
    notes = _control_notes(sid, tmp_path)
    assert {n["text"] for n in notes} == wanted and len({n["id"] for n in notes}) == 40
    assert {n["text"] for n in signals.load_state(tmp_path)["notes"]} == wanted


def test_two_processes_lose_no_note(tmp_path: Path) -> None:
    sid = control.create_session("T", tmp_path)["session_id"]
    writers = [_python(_NOTES, tmp_path, sid, who, 20, stderr=subprocess.PIPE) for who in "ab"]
    for w in writers:
        _, err = w.communicate(timeout=120)
        assert w.returncode == 0, err
    assert {n["text"] for n in _control_notes(sid, tmp_path)} == {f"{who}{i}" for who in "ab" for i in range(20)}


def test_a_simulation_result_does_not_undo_an_edit(tmp_path: Path, monkeypatch) -> None:
    """store_sim_result also loads and saves the whole session."""
    sid = digital.create_session("T", tmp_path)["session_id"]
    diagram = digital.load_session(sid, tmp_path)["diagram"]
    diagram["combinational"]["minterms"] = [1]
    edit = threading.Thread(target=lambda: digital.apply_diagram(sid, diagram, author="agent", op="edit", root=tmp_path))
    load = digital.load_session

    def edited_meanwhile(*args):
        payload = load(*args)
        edit.start()
        edit.join(0.3)
        return payload

    monkeypatch.setattr(digital, "load_session", edited_meanwhile)
    digital.store_sim_result(sid, {"ok": True}, root=tmp_path)
    edit.join()
    saved = load(sid, tmp_path)
    assert saved["last_sim"] == {"ok": True} and saved["diagram"]["combinational"]["minterms"] == [1]


def test_reading_needs_no_lock_and_a_dead_holder_blocks_nobody(tmp_path: Path, monkeypatch) -> None:
    sid = control.create_session("T", tmp_path)["session_id"]
    holder = _python(_HOLD, tmp_path, stdout=subprocess.PIPE)
    try:
        assert holder.stdout.readline().strip() == "held"
        assert _control_notes(sid, tmp_path) == []
        with monkeypatch.context() as quick:
            quick.setattr(kernel, "LOCK_TRIES", 3)
            with pytest.raises(control.StudioError, match="try again"):
                control.add_note(sid, "G", "too early", root=tmp_path)
    finally:
        holder.kill()
        holder.communicate()
    control.add_note(sid, "G", "after", root=tmp_path)
    assert [n["text"] for n in _control_notes(sid, tmp_path)] == ["after"]


def _heard(sid: str, edit) -> list[dict]:
    """Every session event an open page gets while ``edit`` runs, and for a second after."""

    async def listen() -> list[dict]:
        stream = studio_events.sse_stream(sid)
        assert json.loads((await anext(stream))[5:])["type"] == "hello"
        await anext(stream)
        work = asyncio.create_task(asyncio.to_thread(edit))
        got, quiet_from = [], None
        while quiet_from is None or time.monotonic() - quiet_from < 1:
            chunk = await anext(stream)
            if chunk.startswith("data:"):
                got.append(json.loads(chunk[5:]))
                quiet_from = None
            elif work.done():
                quiet_from = quiet_from or time.monotonic()
        await work
        await stream.aclose()
        return got

    return asyncio.run(listen())


@pytest.fixture
def project(tmp_path: Path, monkeypatch) -> Path:
    (tmp_path / "workflows").mkdir()
    monkeypatch.chdir(tmp_path)
    return tmp_path


def test_an_edit_by_another_process_reaches_an_open_page_once(project: Path) -> None:
    sid = control.create_session("T")["session_id"]
    got = _heard(sid, lambda: _python(_NOTES, project, sid, "a", 1).wait(timeout=120))
    assert [(e["type"], e["revision"], e["last_op"][0]["author"]) for e in got] == [("session", 2, "agent")]


def test_an_edit_made_here_is_announced_once_even_when_the_file_is_seen_first(project: Path, monkeypatch) -> None:
    sid = digital.create_session("T")["session_id"]
    publish = studio_events.publish

    def late(*args) -> None:
        time.sleep(0.6)  # the watcher looks every 0.2 s
        publish(*args)

    def edit() -> None:
        digital.apply_diagram(sid, digital.load_session(sid)["diagram"], author="human", op="edit")
        with monkeypatch.context() as slow:
            slow.setattr(studio_events, "publish", late)
            digital.apply_diagram(sid, digital.load_session(sid)["diagram"], author="human", op="edit")

    assert [e["revision"] for e in _heard(sid, edit)] == [2, 3]


def test_two_agents_lose_no_block_and_no_state(project: Path) -> None:
    cs, ds = control.create_session("T")["session_id"], digital.create_session("T")["session_id"]
    pipes = dict.fromkeys(("stdin", "stdout", "stderr"), subprocess.PIPE)
    agents = [_python(_AGENT, cs, ds, who, cwd=project, **pipes) for who in "ab"]
    ready = [a.stdout.readline().strip() for a in agents]
    for a in agents:  # both are loaded: let them start together
        a.stdin.write("go\n")
        a.stdin.flush()
    for a in agents:
        _, err = a.communicate(timeout=120)
        assert a.returncode == 0, err
    assert ready == ["ready", "ready"]
    wanted = {f"{who}{i}" for who in "ab" for i in range(7)}
    assert {b["id"] for b in control.load_session(cs)["diagram"]["blocks"]} == wanted
    assert {st["id"] for st in digital.load_session(ds)["diagram"]["fsm"]["states"]} == wanted


@pytest.mark.parametrize(
    ("tool", "args"),
    [
        ("control_studio_add_block", {"block_id": "new", "type": "gain"}),
        ("control_studio_connect", {"from": "r:out", "to": "y:in"}),
        ("control_studio_set_param", {"block_id": "G", "params": {"k": 7}}),
        ("control_studio_remove", {"block_id": "G"}),
        ("control_studio_auto_layout", {}),
        ("digital_studio_add_state", {"state_id": "new"}),
        ("digital_studio_add_transition", {"from": "S0", "to": "S0", "input": "1"}),
        ("digital_studio_set_minterms", {"minterms": [1]}),
        ("digital_studio_fix_hazard", {}),
    ],
)
def test_an_agents_edit_keeps_what_is_saved_meanwhile(project: Path, monkeypatch, tool: str, args: dict) -> None:
    """Another edit arrives just after the tool has read the session."""
    if tool.startswith("control"):
        studio, tools = control, control_tools
        sid = control.create_session("T", golden="unity_first_order")["session_id"]
        other = ("control_studio_add_block", {"session_id": sid, "block_id": "other", "type": "gain"})
    else:
        studio, tools = digital, digital_tools
        sid = digital.create_session("T", golden="hazard_static1")["session_id"]
        tools.handle_tool("digital_studio_add_state", {"session_id": sid, "state_id": "S0"})
        other = ("digital_studio_add_state", {"session_id": sid, "state_id": "other"})
    load, said = studio.load_session, []
    meanwhile = threading.Thread(target=lambda: said.append(tools.handle_tool(*other)))

    def edited_meanwhile(*a):
        payload = load(*a)
        if meanwhile.ident is None:
            meanwhile.start()
            meanwhile.join(0.3)
        return payload

    monkeypatch.setattr(studio, "load_session", edited_meanwhile)
    said.append(tools.handle_tool(tool, {"session_id": sid, **args}))
    meanwhile.join()
    assert len(said) == 2 and not [out for out in said if "error" in out], said
    diagram = load(sid)["diagram"]
    assert "other" in {row["id"] for row in diagram.get("blocks") or diagram["fsm"]["states"]}
