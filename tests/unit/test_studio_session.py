"""Shared studio session store: op log, undo/redo, merges, listing."""

import os
import subprocess
import sys
from pathlib import Path

import pytest

from electrical_engineer.studio_kernel import session as kernel
from electrical_engineer.studio_kernel.session import (
    SessionError,
    SessionStore,
    append_op,
    reject_over_cap,
)


def test_op_log_records_author_and_undo():
    payload = {"diagram": {"blocks": []}, "op_log": [], "revision": 0}
    append_op(payload, {"op": "create"}, "agent")
    append_op(payload, {"op": "edit"}, "human")
    assert [row["author"] for row in payload["op_log"]] == ["agent", "human"]
    assert payload["revision"] == 2
    assert len(payload["undo_stack"]) == 2


def test_author_must_be_human_or_agent():
    try:
        append_op({}, {"op": "create"}, "system")
    except SessionError as exc:
        assert "human or agent" in str(exc)
    else:
        raise AssertionError("expected SessionError")


def test_cap_rejection():
    reject_over_cap(8, 8, "buses")
    try:
        reject_over_cap(9, 8, "buses")
    except SessionError as exc:
        assert "8" in str(exc)
    else:
        raise AssertionError("expected SessionError")


def _store(**kw) -> SessionStore:
    return SessionStore("demo_studio", "dm-", **kw)


def test_unchanged_edit_logs_but_adds_no_undo_step(tmp_path):
    store = _store()
    sid = store.create({"title": "A", "v": 1}, author="human", target="blank", root=tmp_path)["session_id"]
    out = store.commit(sid, {"title": "A", "v": 1}, author="human", op="edit", root=tmp_path)
    assert out["revision"] == 2 and out["can_undo"] is False


def test_rapid_repeats_merge_into_one_undo_step(tmp_path, monkeypatch):
    now = {"ms": 1_000}
    monkeypatch.setattr(kernel, "_now_ms", lambda: now["ms"])
    store = _store(merge_window_ms=1500)
    sid = store.create({"title": "A", "v": 0}, author="human", target="blank", root=tmp_path)["session_id"]
    for ms, v in ((1_000, 1), (1_500, 12), (2_000, 123)):  # typing 1, 12, 123 into one field
        now["ms"] = ms
        store.commit(sid, {"title": "A", "v": v}, author="human", op="set", target="d", root=tmp_path)
    now["ms"] = 9_000  # later: a new undo step
    store.commit(sid, {"title": "A", "v": 7}, author="human", op="set", target="d", root=tmp_path)
    assert store.undo(sid, root=tmp_path)["diagram"]["v"] == 123
    assert store.undo(sid, root=tmp_path)["diagram"]["v"] == 0
    with pytest.raises(SessionError, match="nothing to undo"):
        store.undo(sid, root=tmp_path)


def test_errors_use_the_studios_own_type(tmp_path):
    class StudioError(ValueError):
        pass

    with pytest.raises(StudioError, match="unknown session"):
        _store(error=StudioError).load("dm-missing", root=tmp_path)


def test_list_skips_untitled_and_filtered_sessions(tmp_path):
    store = _store()
    keep = store.create({"title": "Keep"}, author="human", target="blank", root=tmp_path)["session_id"]
    store.create({"title": ""}, author="human", target="blank", root=tmp_path)
    store.create({"title": "scratch pad"}, author="human", target="blank", root=tmp_path)
    listed = store.list(tmp_path, keep=lambda sid, title: "scratch" not in title)
    assert [i["session_id"] for i in listed] == [keep]


def test_stable_session_id_and_extra_fields(tmp_path):
    store = _store()
    out = store.create({"title": "Run"}, author="agent", target="plant", session_id="dm-run-1", extra={"run_binding": {"k": 2}},
                       presence_author="agent", root=tmp_path)
    assert out["session_id"] == "dm-run-1" and out["run_binding"] == {"k": 2}
    assert store.load("dm-run-1", root=tmp_path)["presence"]["last_author"] == "agent"


_WRITER = """
import sys
from pathlib import Path
from electrical_engineer.signals_studio import state
for i in range(80):
    state.apply_change(author="agent", view="sampling", params={"f": i + 1}, root=Path(sys.argv[1]))
"""


def test_one_process_writes_while_another_reads(tmp_path):
    """No half-written file is ever read, and no write is lost to a reader holding the file (Windows)."""
    from electrical_engineer.signals_studio import state

    state.load_state(tmp_path)
    src = str(Path(kernel.__file__).resolve().parents[2])
    writer = subprocess.Popen(
        [sys.executable, "-c", _WRITER, str(tmp_path)], stderr=subprocess.PIPE, text=True, env={**os.environ, "PYTHONPATH": src}
    )
    seen = [1.0]
    while writer.poll() is None:
        seen.append(state.load_state(tmp_path)["views"]["sampling"]["f"])
    assert writer.returncode == 0, writer.stderr.read()
    assert len(seen) > 20
    assert state.load_state(tmp_path)["views"]["sampling"]["f"] == 80
    folder = tmp_path / ".electrical-engineer" / "signals_studio"
    assert not [p.name for p in folder.iterdir() if "damaged" in p.name or p.name.endswith(".tmp")]


def test_a_failed_save_leaves_the_old_file_and_no_litter(tmp_path, monkeypatch):
    path = tmp_path / "a.json"
    kernel.write_file(path, "1")
    tries = []

    def locked(*_):
        tries.append(1)
        raise PermissionError("in use")

    monkeypatch.setattr(kernel.os, "replace", locked)
    monkeypatch.setattr(kernel.time, "sleep", lambda _: None)
    with pytest.raises(PermissionError):
        kernel.write_file(path, "2")
    assert len(tries) > 5 and path.read_text() == "1" and [p.name for p in tmp_path.iterdir()] == ["a.json"]


def test_a_damaged_session_is_an_error_not_a_crash_and_stays_on_disk(tmp_path):
    store = SessionStore("t", "t-", root=lambda: tmp_path)
    sid = store.create({"title": "A"}, author="human", target="x")["session_id"]
    store.path(sid).write_text('{"diagram": ', encoding="utf-8")
    with pytest.raises(SessionError, match="corrupt"):
        store.load(sid)
    assert store.path(sid).read_text(encoding="utf-8") == '{"diagram": '
    assert store.list() == []
