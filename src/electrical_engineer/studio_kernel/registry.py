"""Studio registry: every studio describes itself once, and the MCP server builds its studio tools from here.

A studio is a package that exposes ``STUDIO = StudioSpec(...)`` (by convention at the bottom of its
``mcp_tools.py``). To add one, write the spec and add its module path to ``STUDIO_MODULES``.
Nothing in ``mcp/server.py`` needs to change. See ``docs/studios/ADDING_A_STUDIO.md``.

The registry enforces the contract (unique ids, prefixes and tool names; every tool carries its
studio's prefix; schemas are objects) and wraps every call in one response envelope:

- every result is a JSON object with ``ok`` (bool) and ``waits`` (bool);
- a failed call has an ``error`` string (and ``ok: false``), and the server marks it ``isError``;
- a handler that raises (a missing argument, a bad value, a bug) becomes an error result instead
  of taking the stdio server down.

What a studio's tools *do* is up to the studio. Only the plumbing is shared.
"""

from __future__ import annotations

import importlib
from collections.abc import Callable
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Any, Literal

StateKind = Literal["session", "singleton", "run", "stateless"]
STATE_KINDS: tuple[str, ...] = ("session", "singleton", "run", "stateless")

Handler = Callable[[str, dict[str, Any]], dict[str, Any]]

# The one list a new studio is added to. Each module must define ``STUDIO``.
STUDIO_MODULES: tuple[str, ...] = (
    "electrical_engineer.control_studio.mcp_tools",
    "electrical_engineer.digital_studio.mcp_tools",
    "electrical_engineer.signals_studio.mcp_tools",
    "electrical_engineer.machines_studio.mcp_tools",
    "electrical_engineer.power_studio.mcp_tools",
    "electrical_engineer.circuit.mcp_tools",
    "electrical_engineer.studio_kernel.mcp_tools",
    "electrical_engineer.collab.mcp_tools",
)


class RegistryError(ValueError):
    """A studio spec breaks the contract. Raised at import, so a bad studio never ships quietly."""


@dataclass(frozen=True)
class StudioSpec:
    """One studio, as the server, the tests and the docs see it.

    ``state`` says where the studio keeps what the student and the agent share:

    - ``session``: one saved document per id, with an op log and undo (Control, Digital, Signals workspaces);
    - ``singleton``: one shared state for the whole project, no history (none today);
    - ``run``: lives in a problem's run folder (Circuit lab, lab collab);
    - ``stateless``: every call stands alone (syllabus simulators).
    """

    id: str
    title: str
    tool_prefix: str
    state: StateKind
    tools: tuple[dict[str, Any], ...]
    handle: Handler
    ui_tab: str | None = None
    summary: str = ""
    # For state "session": the studio's studio_kernel.session.SessionStore (create, commit, undo, redo).
    sessions: Any = None
    # The studio's HTTP routes for the local UI, as "module:function"; the function takes
    # (app, *, root). Named, not imported, so the MCP server never loads FastAPI.
    routes: str | None = None
    # Old tool name -> current name. Old names are still routed (not listed) for one release.
    aliases: dict[str, str] = field(default_factory=dict, compare=False, hash=False)

    @property
    def tool_names(self) -> tuple[str, ...]:
        return tuple(str(t["name"]) for t in self.tools)


def check_spec(spec: StudioSpec) -> None:
    """Raise ``RegistryError`` when one spec is malformed on its own."""
    where = f"studio {spec.id!r}"
    if not spec.id or not spec.id.replace("_", "").isalnum() or spec.id != spec.id.lower():
        raise RegistryError(f"{where}: id must be lower-case letters, digits and underscores")
    if not spec.title:
        raise RegistryError(f"{where}: title is required")
    if not spec.tool_prefix.endswith("_") or spec.tool_prefix != spec.tool_prefix.lower():
        raise RegistryError(f"{where}: tool_prefix must be lower case and end with '_'")
    if spec.state not in STATE_KINDS:
        raise RegistryError(f"{where}: state must be one of {', '.join(STATE_KINDS)}")
    if not spec.tools:
        raise RegistryError(f"{where}: a studio needs at least one tool")
    if not spec.tool_prefix.startswith(spec.id.split("_")[0]):
        raise RegistryError(f"{where}: tool_prefix must start with the studio id (e.g. {spec.id}_studio_)")
    for old, new in spec.aliases.items():
        if new not in spec.tool_names:
            raise RegistryError(f"{where}: alias {old!r} points to {new!r}, which is not one of its tools")
        if old in spec.tool_names:
            raise RegistryError(f"{where}: alias {old!r} is also a current tool name")
    if spec.routes is not None and (spec.routes.count(":") != 1 or not all(spec.routes.split(":"))):
        raise RegistryError(f"{where}: routes must be 'package.module:function'")
    if spec.state == "session":
        from electrical_engineer.studio_kernel.session import SessionStore

        if not isinstance(spec.sessions, SessionStore):
            raise RegistryError(f"{where}: a session studio keeps its sessions in a studio_kernel.session.SessionStore (sessions=...)")
    if not callable(spec.handle):
        raise RegistryError(f"{where}: handle must be callable")
    seen: set[str] = set()
    for tool in spec.tools:
        name = str(tool.get("name") or "")
        if not name.startswith(spec.tool_prefix) or name == spec.tool_prefix:
            raise RegistryError(f"{where}: tool {name!r} must start with {spec.tool_prefix!r}")
        if name in seen:
            raise RegistryError(f"{where}: tool {name!r} is listed twice")
        seen.add(name)
        if not str(tool.get("description") or "").strip():
            raise RegistryError(f"{where}: tool {name!r} needs a description")
        schema = tool.get("inputSchema")
        if not isinstance(schema, dict) or schema.get("type") != "object":
            raise RegistryError(f"{where}: tool {name!r} inputSchema must be a JSON Schema object")
        props = schema.get("properties", {})
        if not isinstance(props, dict):
            raise RegistryError(f"{where}: tool {name!r} inputSchema.properties must be an object")
        missing = set(schema.get("required") or []) - set(props)
        if missing:
            raise RegistryError(f"{where}: tool {name!r} requires undeclared {sorted(missing)}")


def check_all(specs: tuple[StudioSpec, ...]) -> None:
    """Raise ``RegistryError`` when specs clash with each other."""
    ids: set[str] = set()
    names: set[str] = set()
    prefixes: list[str] = []
    for spec in specs:
        check_spec(spec)
        if spec.id in ids:
            raise RegistryError(f"two studios use id {spec.id!r}")
        ids.add(spec.id)
        for other in prefixes:
            if spec.tool_prefix.startswith(other) or other.startswith(spec.tool_prefix):
                raise RegistryError(f"tool prefixes {other!r} and {spec.tool_prefix!r} overlap")
        prefixes.append(spec.tool_prefix)
        dup = names & set(spec.tool_names)
        if dup:
            raise RegistryError(f"tool names used by two studios: {sorted(dup)}")
        names |= set(spec.tool_names)
    old = [a for spec in specs for a in spec.aliases]
    clash = (set(old) & names) | {a for a in old if old.count(a) > 1}
    if clash:
        raise RegistryError(f"old tool names that clash with a tool or another alias: {sorted(clash)}")


@lru_cache(maxsize=1)
def studios() -> tuple[StudioSpec, ...]:
    """Every registered studio, in ``STUDIO_MODULES`` order. Checked once per process."""
    specs: list[StudioSpec] = []
    for path in STUDIO_MODULES:
        spec = getattr(importlib.import_module(path), "STUDIO", None)
        if not isinstance(spec, StudioSpec):
            raise RegistryError(f"{path} must define STUDIO = StudioSpec(...)")
        specs.append(spec)
    out = tuple(specs)
    check_all(out)
    return out


def get(studio_id: str) -> StudioSpec | None:
    return next((s for s in studios() if s.id == studio_id), None)


def route_registrars() -> list[tuple[StudioSpec, Callable[..., None]]]:
    """Each studio's HTTP route function, imported now (the UI server calls this, the MCP server never does)."""
    out = []
    for spec in studios():
        if spec.routes:
            module, func = spec.routes.split(":")
            out.append((spec, getattr(importlib.import_module(module), func)))
    return out


def summaries() -> list[dict[str, Any]]:
    """What the UI and the CLI show for each studio: no handlers, just names."""
    return [
        {
            "id": s.id,
            "title": s.title,
            "state": s.state,
            "ui_tab": s.ui_tab,
            "summary": s.summary,
            "tool_prefix": s.tool_prefix,
            "tools": [{"name": t["name"], "description": t.get("description", "")} for t in s.tools],
        }
        for s in studios()
    ]


def studio_tools() -> list[dict[str, Any]]:
    """Tool definitions of every studio, for ``tools/list``."""
    return [dict(t) for s in studios() for t in s.tools]


@lru_cache(maxsize=1)
def _routes() -> dict[str, StudioSpec]:
    out = {name: s for s in studios() for name in s.tool_names}
    out.update({old: s for s in studios() for old in s.aliases})
    return out


def current_name(tool_name: str) -> str:
    """The current name of a tool, given a current or an old (aliased) name."""
    spec = owner(tool_name)
    return spec.aliases.get(tool_name, tool_name) if spec else tool_name


def owner(tool_name: str) -> StudioSpec | None:
    """The studio a tool belongs to, or None when no studio lists it."""
    return _routes().get(tool_name)


def is_error(payload: dict[str, Any]) -> bool:
    """True when a studio result carries an ``error``: the server then sets ``isError``."""
    return bool(payload.get("error"))


def _fail(message: str) -> dict[str, Any]:
    return {"ok": False, "error": message, "waits": False}


def envelope(payload: Any) -> dict[str, Any]:
    """Give a handler's result the shared shape without changing what it already says."""
    if not isinstance(payload, dict):
        return _fail(f"tool returned {type(payload).__name__}, not an object")
    out = dict(payload)
    out.setdefault("waits", False)
    if "ok" not in out:
        out["ok"] = not out.get("error")
    return out


def call_tool(name: str, args: dict[str, Any] | None) -> dict[str, Any]:
    """Run one studio tool and return its result in the shared envelope. Never raises."""
    spec = owner(name)
    if spec is None:
        return _fail(f"unknown tool {name}")
    current = spec.aliases.get(name, name)
    out = _run(spec, current, args)
    if current != name:
        out["renamed"] = {"from": name, "to": current, "note": "the old name works until the next release"}
    return out


def _run(spec: StudioSpec, name: str, args: dict[str, Any] | None) -> dict[str, Any]:
    if args is not None and not isinstance(args, dict):
        return _fail("arguments must be an object")
    try:
        return envelope(spec.handle(name, dict(args or {})))
    except KeyError as exc:
        return _fail(f"missing argument {exc.args[0]!r} for {name}")
    except (ValueError, TypeError) as exc:
        return _fail(str(exc) or type(exc).__name__)
    except Exception as exc:  # noqa: BLE001 - one bad studio must not take the stdio server down
        return _fail(f"{name} failed: {type(exc).__name__}: {exc}")
