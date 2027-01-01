"""What the student and the agent share: one small network, with undo.

Sessions are ``.electrical-engineer/power_studio/ps-<name>.json`` on the kernel ``SessionStore``;
``default`` is the shared one. Reading never creates a file.

Every edit changes a copy of the network and then ``validate`` looks at the whole of it, so a
refused edit writes nothing.
"""

from __future__ import annotations

import copy
import math
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

from electrical_engineer.runner.runs import project_root
from electrical_engineer.studio_kernel.session import SessionStore, history_flags


class PowerStudioError(ValueError):
    pass


PREFIX = "ps-"
# Dragging one bus or one load slider within this window is one undo step.
STORE = SessionStore("power_studio", PREFIX, error=PowerStudioError, merge_window_ms=1500, root=lambda: project_root())

MAX_BUSES = 6
KINDS = ("supply", "house", "factory", "wind")
# field: (plain name, unit, smallest, largest)
FIELDS: dict[str, tuple[str, str, float, float]] = {
    "mva": ("base power", "MVA", 0.1, 10_000),
    "kv": ("base voltage", "kV", 0.2, 800),
    "x": ("position across", "", 0, 100),
    "y": ("position down", "", 0, 100),
    "r_ohm": ("line resistance", "ohm", 0, 1000),
    "x_ohm": ("line reactance", "ohm", 0.01, 1000),
    "mw": ("load", "MW", -10_000, 10_000),
    "mvar": ("reactive load", "Mvar", -10_000, 10_000),
    "capacitor_mvar": ("capacitor", "Mvar", 0, 10_000),
}
DEFAULT_LINE = {"r_ohm": 0.6, "x_ohm": 1.2}
# What a newly placed bus draws (a wind turbine's negative load is what it makes).
DEFAULT_LOAD = {"house": (1.0, 0.3), "factory": (2.0, 1.0), "wind": (-1.0, 0.0)}


def _town(buses: list[tuple[str, str, float, float]], lines: list[tuple[int, int, float, float]],
          loads: dict[int, tuple[float, float]]) -> dict[str, Any]:
    return {
        "base": {"mva": 10.0, "kv": 11.0},
        "buses": [{"id": f"b{i}", "name": n, "kind": k, "x": x, "y": y} for i, (n, k, x, y) in enumerate(buses, 1)],
        "lines": [
            {"id": f"l{i}", "from": f"b{a}", "to": f"b{b}", "r_ohm": r, "x_ohm": x, "open": False}
            for i, (a, b, r, x) in enumerate(lines, 1)
        ],
        "loads": {f"b{i}": {"mw": p, "mvar": q} for i, (p, q) in loads.items()},
        "capacitors": {},
    }


EXAMPLES: dict[str, dict[str, Any]] = {
    "town": {
        "label": "A town with a ring: cut a line and power goes round",
        "network": _town(
            [("Supply", "supply", 10, 50), ("North street", "house", 40, 22), ("South street", "house", 40, 78),
             ("Factory", "factory", 70, 50), ("Wind farm", "wind", 92, 30)],
            [(1, 2, 0.5, 1.1), (1, 3, 0.5, 1.1), (2, 4, 0.6, 1.2), (3, 4, 0.6, 1.2), (4, 5, 0.8, 1.5)],
            {2: (1.5, 0.5), 3: (1.2, 0.4), 4: (2.5, 1.2), 5: (-1.0, 0.0)},
        ),
    },
    "street": {
        "label": "One long street: the far end dims first",
        "network": _town(
            [("Supply", "supply", 8, 50), ("First house", "house", 32, 50), ("Second house", "house", 54, 50),
             ("Factory", "factory", 74, 50), ("Last house", "house", 94, 50)],
            [(1, 2, 0.4, 0.8), (2, 3, 0.4, 0.8), (3, 4, 0.4, 0.8), (4, 5, 0.4, 0.8)],
            {2: (0.8, 0.3), 3: (0.8, 0.3), 4: (1.5, 0.8), 5: (0.8, 0.3)},
        ),
    },
    "stretched": {
        "label": "A far-off factory, close to collapse",
        "network": _town(
            [("Supply", "supply", 10, 50), ("Village", "house", 45, 50), ("Factory", "factory", 90, 50)],
            [(1, 2, 0.7, 2.0), (2, 3, 0.9, 2.6)],
            {2: (1.4, 0.4), 3: (6.0, 1.8)},
        ),
    },
}
DEFAULT_EXAMPLE = "town"


def example_diagram(name: str, title: str = "Power network") -> dict[str, Any]:
    ex = EXAMPLES.get(name)
    if ex is None:
        raise PowerStudioError(f"There is no example {name!r}. Choose one of: {', '.join(EXAMPLES)}.")
    return {"title": title, **copy.deepcopy(ex["network"])}


def _number(field: str, value: Any) -> float:
    label, unit, lo, hi = FIELDS[field]
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not (math.isfinite(value) and lo <= value <= hi):
        span = f"between {lo:g} and {hi:g} {unit}".rstrip()
        raise PowerStudioError(f"Set the {label} to a number {span} (you gave {value!r}).")
    return float(value)


def _object(value: Any, what: str) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise PowerStudioError(f"Give {what} as an object.")
    return value


def find(diagram: dict[str, Any], group: str, ident: Any) -> dict[str, Any]:
    """The bus or line (``group`` is "buses" or "lines") with this id."""
    for item in diagram[group]:
        if item["id"] == ident:
            return item
    what = "bus" if group == "buses" else "line"
    have = ", ".join(f"{i['id']} ({i['name']})" if "name" in i else i["id"] for i in diagram[group]) or "none"
    raise PowerStudioError(f"There is no {what} {ident!r}. There are: {have}.")


def validate(diagram: dict[str, Any]) -> dict[str, Any]:
    """The network itself when it makes sense; otherwise a sentence that says what does not."""
    for key in ("mva", "kv"):
        _number(key, diagram["base"][key])
    buses = diagram["buses"]
    if len(buses) > MAX_BUSES:
        raise PowerStudioError(f"This studio holds at most {MAX_BUSES} buses. Remove one first.")
    if [b["kind"] for b in buses].count("supply") != 1:
        raise PowerStudioError("A network has exactly one supply.")
    for bus in buses:
        if bus["kind"] not in KINDS:
            raise PowerStudioError(f"A bus is one of: {', '.join(KINDS)} (you gave {bus['kind']!r}).")
        if not isinstance(bus["name"], str) or not 1 <= len(bus["name"].strip()) <= 30:
            raise PowerStudioError("Give the bus a name of 1 to 30 characters.")
        _number("x", bus["x"])
        _number("y", bus["y"])
    kinds = {b["id"]: b["kind"] for b in buses}
    pairs = set()
    for line in diagram["lines"]:
        for end in (line["from"], line["to"]):
            find(diagram, "buses", end)
        pair = frozenset((line["from"], line["to"]))
        if len(pair) < 2:
            raise PowerStudioError("A line needs two different buses.")
        if pair in pairs:
            raise PowerStudioError("Those two buses already have a line between them.")
        pairs.add(pair)
        _number("r_ohm", line["r_ohm"])
        _number("x_ohm", line["x_ohm"])
        if not isinstance(line["open"], bool):
            raise PowerStudioError("A line's 'open' is true (cut) or false.")
    if len({b["id"] for b in buses}) < len(buses) or len({ln["id"] for ln in diagram["lines"]}) < len(diagram["lines"]):
        raise PowerStudioError("Two parts of the network have the same id.")
    for ident in (*diagram["loads"], *diagram["capacitors"]):
        if find(diagram, "buses", ident)["kind"] == "supply":
            raise PowerStudioError("Put loads and capacitors on other buses, not on the supply.")
    for ident, load in diagram["loads"].items():
        mw = _number("mw", load["mw"])
        _number("mvar", load["mvar"])
        if kinds[ident] == "wind" and mw > 0:
            raise PowerStudioError("A wind turbine makes power: give it 0 MW or a negative load, for example -1.")
        if kinds[ident] != "wind" and mw < 0:
            raise PowerStudioError("A house or factory uses power: give it 0 MW or more. Only wind makes power.")
    for value in diagram["capacitors"].values():
        _number("capacitor_mvar", value)
    return diagram


# --- edits: each changes the copy it is given ---------------------------------------------------


def _next_id(items: list[dict[str, Any]], prefix: str) -> str:
    return f"{prefix}{max((int(i['id'][1:]) for i in items), default=0) + 1}"


def add_bus(d: dict[str, Any], kind: Any, x: Any, y: Any, name: Any = None) -> None:
    if kind == "supply":
        raise PowerStudioError("There is already a supply. Add a house, factory or wind turbine.")
    if kind not in DEFAULT_LOAD:
        raise PowerStudioError(f"Add one of: {', '.join(DEFAULT_LOAD)} (you gave {kind!r}).")
    ident = _next_id(d["buses"], "b")
    d["buses"].append({"id": ident, "name": name if name is not None else f"{kind.capitalize()} {ident[1:]}",
                       "kind": kind, "x": _number("x", x), "y": _number("y", y)})
    mw, mvar = DEFAULT_LOAD[kind]
    d["loads"][ident] = {"mw": mw, "mvar": mvar}


def move_bus(d: dict[str, Any], bus: Any, x: Any, y: Any) -> None:
    find(d, "buses", bus).update(x=_number("x", x), y=_number("y", y))


def rename_bus(d: dict[str, Any], bus: Any, name: Any) -> None:
    find(d, "buses", bus)["name"] = name


def remove_bus(d: dict[str, Any], bus: Any) -> None:
    if find(d, "buses", bus)["kind"] == "supply":
        raise PowerStudioError("The supply stays: without it nothing has power.")
    d["buses"] = [b for b in d["buses"] if b["id"] != bus]
    d["lines"] = [ln for ln in d["lines"] if bus not in (ln["from"], ln["to"])]
    d["loads"].pop(bus, None)
    d["capacitors"].pop(bus, None)


def connect(d: dict[str, Any], start: Any, end: Any, r_ohm: Any = None, x_ohm: Any = None) -> None:
    d["lines"].append({
        "id": _next_id(d["lines"], "l"), "from": start, "to": end,
        "r_ohm": DEFAULT_LINE["r_ohm"] if r_ohm is None else _number("r_ohm", r_ohm),
        "x_ohm": DEFAULT_LINE["x_ohm"] if x_ohm is None else _number("x_ohm", x_ohm),
        "open": False,
    })


def disconnect(d: dict[str, Any], line: Any) -> None:
    d["lines"].remove(find(d, "lines", line))


def cut(d: dict[str, Any], line: Any, is_open: bool = True) -> None:
    find(d, "lines", line)["open"] = is_open


def set_load(d: dict[str, Any], bus: Any, mw: Any = None, mvar: Any = None) -> None:
    find(d, "buses", bus)
    if mw is None and mvar is None:
        raise PowerStudioError("Give the load in MW, Mvar or both.")
    load = dict(d["loads"].get(bus) or {"mw": 0.0, "mvar": 0.0})
    if mw is not None:
        load["mw"] = _number("mw", mw)
    if mvar is not None:
        load["mvar"] = _number("mvar", mvar)
    if load["mw"] or load["mvar"]:
        d["loads"][bus] = load
    else:
        d["loads"].pop(bus, None)


def set_capacitor(d: dict[str, Any], bus: Any, mvar: Any) -> None:
    find(d, "buses", bus)
    value = _number("capacitor_mvar", mvar)
    if value:
        d["capacitors"][bus] = value
    else:
        d["capacitors"].pop(bus, None)


def set_base(d: dict[str, Any], mva: Any = None, kv: Any = None) -> None:
    if mva is None and kv is None:
        raise PowerStudioError("Give the base power (MVA), the base voltage (kV) or both.")
    if mva is not None:
        d["base"]["mva"] = _number("mva", mva)
    if kv is not None:
        d["base"]["kv"] = _number("kv", kv)


TRIAL_KEYS = ("base", "loads", "capacitors", "lines")


def trial(diagram: dict[str, Any], values: dict[str, Any]) -> dict[str, Any]:
    """A copy of ``diagram`` with trial values in it; nothing is saved."""
    unknown = sorted(set(values) - set(TRIAL_KEYS))
    if unknown:
        raise PowerStudioError(f"Nothing here is called {unknown[0]!r}. Try: {', '.join(TRIAL_KEYS)}.")
    d = copy.deepcopy(diagram)
    if "base" in values:
        base = _object(values["base"], "base")
        set_base(d, base.get("mva"), base.get("kv"))
    for bus, load in _object(values.get("loads", {}), "loads").items():
        load = _object(load, "each load")
        set_load(d, bus, load.get("mw"), load.get("mvar"))
    for bus, mvar in _object(values.get("capacitors", {}), "capacitors").items():
        set_capacitor(d, bus, mvar)
    for ident, change in _object(values.get("lines", {}), "lines").items():
        line = find(d, "lines", ident)
        for key, value in _object(change, "each line").items():
            if key not in ("open", "r_ohm", "x_ohm"):
                raise PowerStudioError(f"A trial line can change open, r_ohm or x_ohm, not {key!r}.")
            line[key] = value
    return validate(d)


# --- sessions --------------------------------------------------------------------------------

_NAME = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def session_key(session_id: Any = None) -> str:
    name = str(session_id or "default")
    if not _NAME.match(name):
        raise PowerStudioError("Session names use letters, digits, '-' and '_' (at most 64).")
    return name if name.startswith(PREFIX) else PREFIX + name


def _readable(payload: dict[str, Any]) -> bool:
    try:
        validate(payload["diagram"])
        return isinstance(payload["diagram"]["title"], str)
    except (KeyError, TypeError, ValueError, AttributeError):
        return False


def _ensure(sid: str, root: Path | None, *, write: bool = True) -> dict[str, Any]:
    """The stored session, or a new default one. A damaged file is kept under another name."""
    damaged = STORE.path(sid, root).is_file()
    if damaged:
        try:
            payload = STORE.load(sid, root)
        except PowerStudioError:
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


def edit(
    session_id: Any, change: Callable[[dict[str, Any]], Any], *, author: str, op: str,
    target: str | None = None, root: Path | None = None,
) -> dict[str, Any]:
    """Apply ``change`` to the network and save it as one undo step."""
    sid = session_key(session_id)
    with STORE.lock(root):  # from reading to saving, so an edit made meanwhile is not lost
        diagram = copy.deepcopy(_ensure(sid, root, write=False)["diagram"])
        change(diagram)
        validate(diagram)  # may refuse: then nothing is written
        _ensure(sid, root)
        STORE.commit(sid, diagram, author=author, op=op, target=target, agent_hold_ms=4000, root=root)
        return load_state(sid, root)


def replace_with(name: str, *, author: str, op: str, session_id: Any = None, root: Path | None = None) -> dict[str, Any]:
    """Load an example over the network (the title stays)."""
    return edit(session_id, lambda d: d.update(example_diagram(name, d["title"])), author=author, op=op, root=root)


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
