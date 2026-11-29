"""Shared studio session op_log."""

from electrical_engineer.studio_kernel.session import SessionError, append_op, reject_over_cap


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
