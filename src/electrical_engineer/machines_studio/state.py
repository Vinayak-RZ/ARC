"""What the student and the agent share: one motor, its load and the chosen point, with undo.

Sessions are ``.electrical-engineer/machines_studio/ms-<name>.json`` on the kernel ``SessionStore``;
``default`` is the shared one. Reading never creates a file.
"""

from __future__ import annotations

import math
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

from electrical_engineer.runner.runs import project_root
from electrical_engineer.studio_kernel.session import SessionStore, history_flags


class MachinesStudioError(ValueError):
    pass


PREFIX = "ms-"
# Slider drags on the same fields within this window are one undo step.
STORE = SessionStore("machines_studio", PREFIX, error=MachinesStudioError, merge_window_ms=1500, root=lambda: project_root())

# field: (plain name, unit, smallest, largest)
MOTOR_FIELDS: dict[str, tuple[str, str, float, float]] = {
    "v_line_v": ("line voltage", "V", 1, 100_000),
    "f_hz": ("supply frequency", "Hz", 1, 1000),
    "f_rated_hz": ("rated frequency", "Hz", 1, 1000),
    "poles": ("number of poles", "", 2, 48),
    "r1_ohm": ("stator resistance R1", "ohm", 0, 10_000),
    "x1_ohm": ("stator reactance X1", "ohm", 0.001, 10_000),
    "r2_ohm": ("rotor resistance R2", "ohm", 0.001, 10_000),
    "x2_ohm": ("rotor reactance X2", "ohm", 0.001, 10_000),
    "xm_ohm": ("magnetising reactance Xm", "ohm", 0.001, 100_000),
}
OTHER_FIELDS: dict[str, tuple[str, str, float, float]] = {
    "load_nm": ("load torque", "N·m", 0, 10_000_000),
    "slip": ("slip", "", -1, 2),
    "speed_rpm": ("speed", "rpm", -120_000, 120_000),
}
SET_FIELDS = (*MOTOR_FIELDS, *OTHER_FIELDS, "v_follows_f", "follow_load")


def _motor(*values: float) -> dict[str, float]:
    return dict(zip(MOTOR_FIELDS, values, strict=True))


EXAMPLES: dict[str, dict[str, Any]] = {
    "400v_50hz": {
        "label": "400 V, 50 Hz, 4 poles",
        "motor": _motor(400, 50, 50, 4, 0.5, 1.2, 0.4, 1.2, 40),
        "load_nm": 50.0,
    },
    "460v_60hz": {
        "label": "460 V, 60 Hz, 4 poles",
        "motor": _motor(460, 60, 60, 4, 0.641, 1.106, 0.332, 0.464, 26.3),
        "load_nm": 60.0,
    },
}
DEFAULT_EXAMPLE = "400v_50hz"


def example_diagram(name: str, title: str = "Induction motor") -> dict[str, Any]:
    ex = EXAMPLES.get(name)
    if ex is None:
        raise MachinesStudioError(f"There is no example {name!r}. Choose one of: {', '.join(EXAMPLES)}.")
    return {
        "title": title,
        "motor": dict(ex["motor"]),
        "load_nm": ex["load_nm"],
        "v_follows_f": False,
        # At most one of these is set. Both empty: look at the point where the motor settles for the load.
        "slip": None,
        "speed_rpm": None,
    }


def _number(field: str, value: Any) -> float:
    label, unit, lo, hi = {**MOTOR_FIELDS, **OTHER_FIELDS}[field]
    span = f"between {lo:g} and {hi:g} {unit}".rstrip()
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not (math.isfinite(value) and lo <= value <= hi):
        hint = " To see generating, set a speed above synchronous speed instead." if field == "load_nm" else ""
        raise MachinesStudioError(f"Set the {label} to a number {span} (you gave {value!r}).{hint}")
    if field == "poles" and value % 2:
        raise MachinesStudioError(f"Set the number of poles to an even number: 2, 4, 6 and so on (you gave {value:g}).")
    return int(value) if field == "poles" else float(value)


def apply_values(diagram: dict[str, Any], values: dict[str, Any]) -> dict[str, Any]:
    """A copy of ``diagram`` with ``values`` in it. Everything is checked before anything changes."""
    unknown = sorted(set(values) - set(SET_FIELDS))
    if unknown:
        raise MachinesStudioError(f"There is no setting called {unknown[0]!r}. Use: {', '.join(SET_FIELDS)}.")
    if values.get("slip") is not None and values.get("speed_rpm") is not None:
        raise MachinesStudioError("Give a slip or a speed, not both.")
    out = {**diagram, "motor": dict(diagram["motor"])}
    for key, value in values.items():
        if key in MOTOR_FIELDS:
            out["motor"][key] = _number(key, value)
        elif key == "load_nm":
            out[key] = _number(key, value)
        elif key in ("v_follows_f", "follow_load"):
            if not isinstance(value, bool):
                raise MachinesStudioError(f"Set {key} to true or false.")
            if key == "v_follows_f":
                out[key] = value
            elif value:
                out["slip"] = out["speed_rpm"] = None
        elif value is not None:  # slip or speed: choosing one forgets the other
            out["slip"] = out["speed_rpm"] = None
            out[key] = _number(key, value)
        else:
            out[key] = None
    return out


# --- sessions --------------------------------------------------------------------------------

_NAME = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def session_key(session_id: Any = None) -> str:
    name = str(session_id or "default")
    if not _NAME.match(name):
        raise MachinesStudioError("Session names use letters, digits, '-' and '_' (at most 64).")
    return name if name.startswith(PREFIX) else PREFIX + name


def _readable(payload: dict[str, Any]) -> bool:
    d = payload.get("diagram")
    try:
        base = example_diagram(DEFAULT_EXAMPLE)
        apply_values(base, {**d["motor"], **{k: d[k] for k in ("load_nm", "v_follows_f", "slip", "speed_rpm")}})
        return set(d["motor"]) == set(MOTOR_FIELDS)
    except (KeyError, TypeError, ValueError):
        return False


def _ensure(sid: str, root: Path | None, *, write: bool = True) -> dict[str, Any]:
    """The stored session, or a new default one. A damaged file is kept under another name."""
    damaged = STORE.path(sid, root).is_file()
    if damaged:
        try:
            payload = STORE.load(sid, root)
        except MachinesStudioError:
            payload = {}
        if _readable(payload):
            return payload
    diagram = example_diagram(DEFAULT_EXAMPLE)
    if not write:
        return {"diagram": diagram, "revision": 1}
    if damaged:
        STORE.set_aside(sid, root)
    return STORE.create(diagram, author="human", target="blank", session_id=sid, root=root)


def load_state(session_id: Any = None, root: Path | None = None) -> dict[str, Any]:
    sid = session_key(session_id)
    payload = _ensure(sid, root, write=False)
    return {
        "session_id": sid.removeprefix(PREFIX),
        "revision": payload["revision"],
        "last_author": (payload.get("presence") or {}).get("last_author", "system"),
        **history_flags(payload),
        **payload["diagram"],
    }


def _commit(
    session_id: Any, change: Callable[[dict[str, Any]], dict[str, Any]], *, author: str, op: str, target: str | None, root: Path | None
) -> dict[str, Any]:
    sid = session_key(session_id)
    with STORE.lock(root):  # from reading to saving, so an edit made meanwhile is not lost
        stored = _ensure(sid, root, write=False)
        diagram = change(stored["diagram"])  # may refuse: then nothing is written
        _ensure(sid, root)
        STORE.commit(sid, diagram, author=author, op=op, target=target, agent_hold_ms=4000, root=root)
        return load_state(sid, root)


def set_values(values: dict[str, Any], *, author: str, session_id: Any = None, root: Path | None = None) -> dict[str, Any]:
    if not values:
        raise MachinesStudioError(f"Give at least one setting to change: {', '.join(SET_FIELDS)}.")
    return _commit(session_id, lambda d: apply_values(d, values), author=author, op="set", target=",".join(sorted(values)), root=root)


def load_example(name: str, *, author: str, session_id: Any = None, root: Path | None = None) -> dict[str, Any]:
    return _commit(session_id, lambda d: example_diagram(name, d["title"]), author=author, op=f"example:{name}", target=None, root=root)


def reset(*, author: str, session_id: Any = None, root: Path | None = None) -> dict[str, Any]:
    return _commit(session_id, lambda d: example_diagram(DEFAULT_EXAMPLE, d["title"]), author=author, op="reset", target=None, root=root)


def undo(*, author: str, session_id: Any = None, root: Path | None = None) -> dict[str, Any]:
    sid = session_key(session_id)
    with STORE.lock(root):
        _ensure(sid, root)
        STORE.undo(sid, author=author, root=root)
        return load_state(sid, root)


def redo(*, author: str, session_id: Any = None, root: Path | None = None) -> dict[str, Any]:
    sid = session_key(session_id)
    with STORE.lock(root):
        _ensure(sid, root)
        STORE.redo(sid, author=author, root=root)
        return load_state(sid, root)
