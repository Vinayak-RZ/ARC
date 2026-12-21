# Adding or extending a studio

A **studio** is an interactive surface that a student and an agent share: the student works in the
localhost UI, the agent works through MCP tools, and both see the same state. Control, Digital,
Signals and Circuit are studios; so are the one-shot syllabus simulators and the lab-collab tool.

Every studio describes itself once, as a `StudioSpec`, and the MCP server builds its tool list from
those specs. You never edit `mcp/server.py` to add a studio.

Tracking issue: [#93](https://github.com/Vinayak-RZ/ARC/issues/93).

## What the registry gives you, and what it asks

**Shared (you don't write it):**

- Tool listing and routing in `mcp/server.py` (`CORE_TOOLS` first, then every studio's tools).
- One response envelope: every result has `ok` and `waits`; `ok: false` + `error` is marked
  `isError` for the host. A handler that raises becomes an error result, not a crashed server.
- Contract tests that run over every registered studio
  (`tests/unit/test_studio_registry_contract.py`).

**Required of every studio (checked at import and in CI):**

| Rule | Why |
|---|---|
| Unique `id` (lower case, `_` allowed) | One name across docs, CLI, UI |
| Unique `tool_prefix` ending in `_`, starting with the studio id (`<id>_studio_` by convention), not overlapping another prefix | Agents and routing can tell studios apart |
| Every tool name starts with the prefix | Same |
| Every tool has a description and an `inputSchema` of `type: object`; every `required` key is in `properties` | Hosts validate arguments from the schema |
| `state` is `session`, `singleton`, `run` or `stateless` | Says where shared state lives (below) |
| Calling any tool with `{}` returns a result or a clear error, never an exception | A missing argument must not take the server down |
| `ui_tab`, when set, is a `tab` in `ui/src/studio-engine/catalog.js` | The agent's `ui_url` opens a real page |
| A `session` studio sets `sessions=` to its `SessionStore`, and create → edit → undo → redo round-trips | One undo model for students and agents |
| Tools never block (`waits: false`) | MCP never waits on a human (ARCHITECTURE §2.2) |

**Free (the studio decides):** which tools exist and what they do. Studios cover different
topics; the registry standardises the plumbing, not the verbs.

## Choosing a state model

| `state` | Use when | Example | Where it lives |
|---|---|---|---|
| `session` | The student **builds** something (a diagram, a machine) worth naming, reopening and undoing | Control, Digital | `.electrical-engineer/<id>/<session>.json` with op log, undo, redo |
| `singleton` | The student **explores** fixed views by turning knobs; one shared state is enough | Signals | `.electrical-engineer/<id>/state.json` |
| `run` | The work belongs to a problem's evidence | Circuit lab, lab collab | `runs/<run_id>/` |
| `stateless` | Each call is a calculation | Syllabus simulators | nothing saved |

A `session` studio keeps its sessions in a `studio_kernel.session.SessionStore` and passes it as
`sessions=` in its `StudioSpec`. The store owns the file per session, the op log, undo/redo, presence,
the recent-sessions list and the SSE publish; the studio keeps only its schema and what an edit does
to its diagram. Control and Digital are examples (`control_studio/session.py` is under 200 lines):

```python
STORE = SessionStore("my_studio", "ms-", error=StudioError, merge_window_ms=1500)

def apply_diagram(session_id, diagram, *, author, op, target=None, root=None):
    return STORE.commit(session_id, parse_diagram(diagram), author=author, op=op, target=target, root=root)
```

The contract test creates, edits, undoes and redoes a session in every registered session studio.

## Renaming a tool

Hosts and skills remember tool names, so a rename keeps the old name working for one release: put
`{"old_name": "new_name"}` in the spec's `aliases`. The old name is no longer listed, still routes to
the new tool, and its result carries `renamed: {from, to, note}` so the agent learns the new name.
Remove the alias in the release after, with a line in the release notes.

Renamed in #93 (old names work until the next release):

| Old | New |
|---|---|
| `arc_circuit_lab_<verb>` (open, set_graph, add_part, connect, simulate, finish_solve, re_derive, get) | `circuit_studio_<verb>` |
| `arc_circuit_derive_verify`, `arc_circuit_image_to_netlist`, `arc_circuit_unit_benchmark` | `circuit_studio_derive_verify`, `circuit_studio_image_to_netlist`, `circuit_studio_unit_benchmark` |
| `arc_lab_finish_control` | `lab_collab_finish_control` |

## Naming tools

Use these names **when your studio has the concept**; skip the ones it doesn't:

| Verb | Typical arguments | Typical result |
|---|---|---|
| `<prefix>create` / `<prefix>get_state` | `session_id?`, `example?` | id, `revision`, state, `ui_url` |
| edits: `add_*`, `connect`, `set_*`, `remove` | id, the change | `revision` |
| `<prefix>validate` | id | `ok`, `issues[]` (a failed validation is `ok: false` **without** `error`) |
| `<prefix>simulate` / `<prefix>analyze` | id, options | numbers, figure paths, `unchecked` markers |
| `<prefix>export` | id, `path?` | `paths[]` |
| `<prefix>show` | view or id | `ui_url` |

Anything specific to your topic (`minimize`, `fix_hazard`, `auto_layout`) gets its own descriptive
name under your prefix.

Numbers an agent may quote must say whether a solver checked them (`verified` / `unchecked`), as
the other studios do. Don't invent capability ids: use the registry in
[`docs/ARCHITECTURE.md`](../ARCHITECTURE.md) §0 or add a [`docs/CANNOT_DO.md`](../CANNOT_DO.md) row.

## What you get from registering

- **MCP:** your tools are listed and routed (`mcp/server.py`).
- **HTTP:** your `routes` are mounted, and `GET /api/studios` lists your studio and its tools.
- **CLI:** `electrical-engineer studio list`, `studio tools <id>` and `studio call <tool> --args '{…}'`
  reach your tools with the same results agents get.
- **Checks:** the contract tests, including that every card in `catalog.js` is a registered studio
  (or a syllabus kind).

## Checklist for a new studio

1. `src/electrical_engineer/<id>_studio/` with:
   - `schema.py`: the state shape and validation (raise a `ValueError` subclass with a message a
     student can act on);
   - `compute.py` / `simulate.py`: the model, called by MCP, HTTP and CLI alike;
   - `session.py` or `state.py` if the studio keeps state (built on `studio_kernel/session.py`);
   - `mcp_tools.py`: copy [`template/mcp_tools.py`](template/mcp_tools.py).
2. Add the module path to `STUDIO_MODULES` in `src/electrical_engineer/studio_kernel/registry.py`.
3. HTTP routes in `src/electrical_engineer/ui_server/<id>_studio_routes.py`, calling the same
   functions as the MCP tools: one `register_<id>_studio_routes(app, *, root)` named in your spec as
   `routes="electrical_engineer.ui_server.<id>_studio_routes:register_<id>_studio_routes"`. The UI
   server mounts it from the registry; don't edit `ui_server/app.py`. (It is a name, not an import,
   so the MCP server never loads FastAPI.)
4. UI: a slot under `ui/src/slots/<id>_studio/`, a card in `ui/src/studio-engine/catalog.js`, and
   tokens from [`docs/design/DESIGN.md`](../design/DESIGN.md).
5. Tests: goldens for the model (`tests/unit/test_<id>_studio_*.py`); the contract tests cover the
   MCP surface automatically.
6. Run `uv run --extra dev pytest tests/unit/test_studio_registry_contract.py` and the studio's own
   tests.

## Extending an existing studio

Add the tool to that studio's `TOOL_DEFS` and handle it in its `handle_tool`. Nothing outside the
studio's package changes. Keep the existing tool names: hosts and saved prompts depend on them.
