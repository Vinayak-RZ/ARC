# Arc — extensive internals

Companion to the main [README](../README.md). Concepts first, then how the repo
runs, then every first-party package. Do not invent paths.

Human walkthrough of harness vs kernel, in plain language: [`ON_THE_HARNESS.md`](ON_THE_HARNESS.md).

## Table of contents

- [1. Domain concepts](#1-domain-concepts)
- [2. How this repository runs](#2-how-this-repository-runs)
- [3. Package map](#3-package-map)
- [4. Packages](#4-packages)
- [5. Configuration](#5-configuration)
- [6. Tests and CI](#6-tests-and-ci)
- [7. Further reading](#7-further-reading)
- [8. Future advancements](#8-future-advancements)

## 1. Domain concepts

- **Named recipe.** A checked-in YAML DAG (`workflows/**/*.yaml`) with `id` and `nodes.{id}.{activity,needs}`. YAML is **replay of a capability binding**, not the domain. The router picks a row; it does not invent edges or capability ids.
- **Capability.** Domain name for what kind of check is allowed (`algebraic-check`, `lumped-circuit-sim`, …). Providers (`run-spice`, …) are this-pass keys. See [`ARCHITECTURE.md`](ARCHITECTURE.md) §0.
- **unchecked.** The word written in run files when a number was not verified. Used when a simulator is missing or a numeric check fails. `EE_ALLOW_ALL` skips *asks*, not this label.
- **Deterministic runner.** The YAML DAG has no model inside it. Same recipe plus same inputs, same path. Chat prose can still vary.
- **Run dir.** `runs/<4char>-<UTC>/` holds `evidentiary.json` (alias `summary.json`), `observation.json`, optional `plan.md` / `argument.md`, `nodes/<id>/out.json`, optional `confirmed.json`. Audit only — no crash-resume.
- **Gate.** TOML most-restrictive merge; third interrupt aborts. MCP never waits: fail-closed with `ui_url`.
- **Confirm ≠ simulate.** Photo and C5 stop after `confirm-topology`. C4 `simulate-after-confirm` requires `confirmed.json` before `run-spice`.
- **Pages.** `ui/src/shell/AppShell.jsx` picks the page from the address (`?view=…`, or `?problem=<run id>`). Studios, the library and the parts of a run register themselves with `register(name, Component)` in `ui/src/slots/`. No LLM client in the browser. The Unchecked label is `summary.unchecked === true`, not a substring match on JSON. Addresses: [`ui-ia.md`](ui-ia.md).
- **Studio registry.** Every studio describes itself once in `studio_kernel/registry.py`. MCP, HTTP and the command line get their tools from it. See [`studios/ADDING_A_STUDIO.md`](studios/ADDING_A_STUDIO.md).
- **RAG facade.** EE owns `book_id` / `chapter_id` / `folder_tag` / `domain_tag`. Empty retrieval is a first-class `empty: true`. Engine: `hybrid-graph` (BM25 and dense search, then at most two typed hops). Ingest/query graphs: [`architecture/rag.md`](architecture/rag.md).

## 2. How this repository runs

```mermaid
sequenceDiagram
  participant S as Student or host
  participant CLI as electrical-engineer
  participant FSM as YAML FSM
  participant N as REGISTRY nodes
  participant UI as FastAPI 127.0.0.1:8765
  S->>CLI: run RECIPE | mcp run_workflow | ui
  CLI->>FSM: load YAML, new run dir
  FSM->>N: ready-set, sorted ids
  N-->>FSM: dict (value or unchecked)
  FSM-->>CLI: summary.json
  CLI-->>UI: GET /api/runs
  UI-->>S: pages + confirm POST
```

**Consumer install:** not available yet. There is no PyPI release and no desktop installer. After a release it will be `pip install electrical-engineer` or `uvx electrical-engineer <cmd>`; today the same wheel can be built locally. The wheel bundles `workflows/`, `hosts/`, and `ui/dist` under `electrical_engineer/_bundle/` (see `electrical_engineer.paths.install_root`). Build: `npm run build` in `ui/`, then `scripts/build_release_wheel.py`; smoke: `scripts/smoke_wheel_install.py`.

**Contributor install:** pip (`pip install -e ".[dev]"`) or uv (`uv sync --extra dev`) from a clone, plus one UI build (`npm ci && npm run build` in `ui/`). Entry: `electrical-engineer` → `electrical_engineer.cli:main`. UI auto-opens unless `EE_NO_BROWSER=1`. MCP is line-delimited JSON-RPC on stdio. The page works without an assistant. With one: paste a prompt from the README, load `skills/SKILL.md`, run recipes, and open `127.0.0.1:8765` for the circuit (`graph.json`) or block diagram (`control_diagram.json`).

## 3. Package map

| Package | Path | Role | Entry |
|---------|------|------|-------|
| `electrical_engineer` | `src/electrical_engineer/` | CLI, runner, nodes, MCP, RAG, eval | `electrical-engineer` |
| `electrical-engineer-ui` | `ui/` | Vite React workspace | `npm run dev` / FastAPI `ui/dist` |
| recipes | `workflows/` | Named YAML | `electrical-engineer workflows` |
| skills | `skills/` | Pedagogy markdown | host copy/symlink |
| gold | `eval/gold/` | Licence-clean tasks | `electrical-engineer eval` |
| course notes, traps | `knowledge/` | Method notes and the course pages shown in Learn | Learn page, `knowledge/README.md` |

Vendored Cursor config (`.cursor/`) is not a product package; see `.cursor/VENDOR.md`.

## 4. Packages

### 4.1 `electrical_engineer`

**What it is for.** The installable H3 co-solver: parse YAML, run nodes, score gold, serve localhost HTTP, speak MCP.

**How it is used.** `uv run electrical-engineer <cmd>` or `python -m electrical_engineer`.

**How it works.** `cli.py` dispatches. `runner.execute.execute` loads a recipe, wraps `REGISTRY` with `run_dir`, writes `summary.json`.

#### File map

| File | Why it is here | What it does |
|------|----------------|--------------|
| `src/electrical_engineer/cli.py` | Console script | argparse surface |
| `src/electrical_engineer/__main__.py` | `python -m` | calls `main` |
| `src/electrical_engineer/catalog.py` | Discovery | YAML ids |
| `src/electrical_engineer/unchecked.py` | Invariant | exact token |
| `src/electrical_engineer/runner/fsm.py` | DAG | ready-set, cycle reject, 16 cap |
| `src/electrical_engineer/runner/runs.py` | Isolation | run ids |
| `src/electrical_engineer/runner/execute.py` | Glue | one run → summary |
| `src/electrical_engineer/gates/policy.py` | Safety | most-restrictive TOML |
| `src/electrical_engineer/router/hybrid.py` | Routing | explicit / Δ0.15 ask / unmatched |
| `src/electrical_engineer/nodes/registry.py` | Activities | register + summary |
| `src/electrical_engineer/studio_kernel/` | Studios | registry, `SessionStore`, the one-shot simulators |
| `src/electrical_engineer/control_studio/`, `digital_studio/`, `signals_studio/`, `circuit/` | The four large studios | model, sessions, MCP tools |
| `src/electrical_engineer/collab/` | Shared work on a run | lab history, derived against simulated |
| `src/electrical_engineer/engines/` | Engines | SPICE runners, control, power, rectifiers |
| `src/electrical_engineer/engines/solvers/` | Closed-form solvers | the 36 forms of Solve, the practice questions, the working |
| `src/electrical_engineer/learn/` | Learn | courses, revision map, progress, achievements |
| `src/electrical_engineer/reference/` | Reference tables | data with sources, search |
| `src/electrical_engineer/web_verify/` | Web evidence | claims with address, quote and time |
| `src/electrical_engineer/nodes/sim.py` | Verifiers | spice/control/matlab-if-present/load-flow/check-numeric |
| `src/electrical_engineer/matlab_mcp.py` | Optional MATLAB | stdio NDJSON client; missing fail-closed |
| `src/electrical_engineer/hosts_install.py` | Homework adapters | per-pack Cursor/Codex/Claude wrappers |
| `src/electrical_engineer/nodes/photo.py` | Vision + explain | photo stages, retrieve, solve-explain |
| `src/electrical_engineer/mcp/server.py` | Hosts | stdio JSON-RPC |
| `src/electrical_engineer/ui_server/` | UI API | `app.py` binds 127.0.0.1 and serves runs, engines and files; one `*_routes.py` each for Learn, Solve, circuit import, the small studios and the Control, Digital and Signals studios |
| `src/electrical_engineer/rag/` | Retrieval | inventory + filters; ingest/query graphs in `docs/architecture/rag.md` |
| `src/electrical_engineer/local_llm/` | Optional daemon | skip-if-missing |
| `src/electrical_engineer/memory/store.py` | Notes | 32KiB cap |
| `src/electrical_engineer/compose/graph.py` | Advanced DAG | 16/24 |
| `src/electrical_engineer/vision/fixtures.py` | CI photo | no VLM |
| `src/electrical_engineer/eval_runner/score.py` | Gold | compare expect.json |

### 4.2 `electrical-engineer-ui`

**What it is for.** Persistent workspace chrome.

**How it is used.** `electrical-engineer ui` serves `ui/dist` when built; Vite `server.host` is 127.0.0.1.

**How it works.** `App.jsx` renders `shell/AppShell.jsx`, which picks the page. Zustand (`store.js`) holds the page, the open run and the layout. Lessons done, questions to try again and panel sizes stay in the browser's local storage.

#### File map

| File | Why it is here | What it does |
|------|----------------|--------------|
| `ui/src/tokens.css`, `ui/src/tokens.js` | Colours and sizes from [`design/DESIGN.md`](design/DESIGN.md) | `--ee-*` variables |
| `ui/src/shell/` | Frame | sidebar, top bar, search (Ctrl K), resizable panels, "server is down" strip |
| `ui/src/pages/` | Pages | Home, Learn, a course, Problems, one problem, Studios, Settings, Workspaces (empty) |
| `ui/src/explore/` | Lessons | [`README.md`](../ui/src/explore/README.md) has the rules |
| `ui/src/revision/` | Revision map | the four views, formula sheet, practice paper |
| `ui/src/solve/` | Solve and Practise | forms, live answer, questions to try again |
| `ui/src/studio-engine/bench/` | Small studios | `fields.js` has names, units and ranges in one table |
| `ui/src/studio-engine/geometry/`, `drawings.json` | Drawings of solved problems | symbols with their terminals, and a wire router |
| `ui/src/studio-engine/circuit/`, `CircuitSandbox.jsx` | Circuit Studio | toolbar, inspector, waveform dock, import; the live drawing (`live.js` reads currents from the simulate reply) and the games (`games.js`) |
| `ui/src/slots/` | Control, Digital and Signals studios, library, gallery, parts of a run | `registry.js` has `register` / `renderSlot` |
| `ui/src/store.js` | Layout | zustand |
| `ui/vite.config.js` | Dev server | loopback |
| `ui/package-lock.json` | Reproducible npm | lockfile for `npm run build` |
| `assets/brand/arc-icon.png` | Product mark | master app icon (transparent); copy at `ui/public/arc-icon.png` for `/arc-icon.png` |
| `assets/brand/arc-lockup.png` | README lockup | icon + ARC + AI Electrical Engineer |

### 4.3 recipes (`workflows/`)

**What it is for.** The catalog students actually run.

**How it is used.** `electrical-engineer run <id>`.

**How it works.** One YAML per id, 81 in all. Folders: `_cross`, `common`, `circuits`, `control`, `signals`, `machines`, `power`, `electronics`, `measurements`, `em`, `power_electronics`, `maths`.

### 4.4 skills (`skills/`)

**What it is for.** Pedagogy for hosts. No secrets.

**How it is used.** Copy/symlink per [`docs/hosts/README.md`](hosts/README.md), or `electrical-engineer hosts install --into <homework>`.

### 4.4b specialists (`hosts/agents/`)

**What it is for.** 12 spawnable EE child agents the **rented host** starts. Not a Python loop.

**How it is used.** Cards live in git. `hosts install` copies them into homework `.cursor/agents/`, `.codex/agents/`, `.claude/agents/`. Never this product `.cursor/`.

**How it works.** Shared law in `hosts/adapters/specialist-body.md`. At most two live. Same EE MCP. `ee-simulink` still must not call `model_*` host tools.

### 4.5 gold (`eval/gold/`)

**What it is for.** Known-answer tasks: 60 in ten packs, 31 of them circuits with answers from ngspice. Without ngspice most circuit tasks fail.

**How it is used.** `electrical-engineer eval --pack circuits`.

## 5. Configuration

| Name | Role |
|------|------|
| `EE_NO_BROWSER` | `1` skips auto-open |
| `EE_UI_PORT` | port of the page; default 8765 |
| `EE_NO_SEED` | `1` leaves an empty Home without the sample problems |
| `EE_ALLOW_ALL` | skip asks; **not** unchecked |
| `EE_LOCAL_LLM_URL` | OpenAI-compat base; unset = skip |
| `EE_LOCAL_LLM_MODEL` | optional model name |
| `EE_MATLAB_MCP_BIN` | path to `matlab-mcp-server` or CI stub |
| `EE_MATLAB_MCP_TIMEOUT` | seconds; default 120 |
| `EE_SIMULINK_TOOLS_JSON` | path to Simulink Agentic Toolkit `tools.json`; unset = fail closed |
| `MW_MCP_SERVER_EXTENSION_FILE` | alternate `:`/`;`-separated extension files |
| `problem.json` | cwd payload for `run` |

Python 3.11+, `uv`, hatchling. Optional tools (PySpice, python-control, pandapower, sympy) are imported if present.

## 6. Tests and CI

- `uv run ruff check . && uv run pytest -q`
- `./scripts/validate.sh` — lint, pytest, eval circuits, refuse `0.0.0.0`
- `.github/workflows/ci.yml` — Ubuntu only: lint, import, UI build and UI unit tests. The Python tests, ngspice and the browser tests are run by hand
- In `ui/`: `npm run test:unit`, and `npm run test:e2e` against a running page
- Layout: `tests/unit/`, `tests/integration/`, `eval/gold/`
- Brand: `assets/brand/arc-icon.png`, `assets/brand/arc-lockup.png`, `ui/public/arc-icon.png`

## 7. Further reading

- [`ON_THE_HARNESS.md`](ON_THE_HARNESS.md): what Arc puts on a rented harness
- [`docs/architecture/rag.md`](architecture/rag.md): RAG ingest vs query graphs (kernel)
- [`docs/PID.md`](PID.md), [`docs/PRD.md`](PRD.md), [`docs/ARCHITECTURE.md`](ARCHITECTURE.md)
- [`docs/WORKFLOWS.md`](WORKFLOWS.md), [`docs/CANNOT_DO.md`](CANNOT_DO.md)
- [`docs/design/DESIGN.md`](design/DESIGN.md), and the older [`docs/design/DESIGN-coinbase.md`](design/DESIGN-coinbase.md)
- [`docs/planning/R1_BOOT.md`](planning/R1_BOOT.md), [`docs/planning/R1_BOOT_SHIP.md`](planning/R1_BOOT_SHIP.md), [`docs/planning/SCORECARD.md`](planning/SCORECARD.md)
- Spike: [`research/notes/rag-spike-results-2026-09.md`](../research/notes/rag-spike-results-2026-09.md)

## 8. Future advancements

1. Re-run the RAG spike on a licensed chapter with LightRAG 1.5 numbers before swapping engines.
2. Live licensed MATLAB on a student desktop; tests keep the fake stdio stub. Simulink toolkit is kernel-mediated (`run-simulink-if-present`); live `.slx` gold is later.
3. BYOK / HTTP MCP — explicitly later-graph in PID; do not pretend they shipped. Wheel packaging and `uvx` path are in-tree (`scripts/build_release_wheel.py`); live PyPI upload still needs a maintainer token / release.
4. A desktop app that starts Arc without a terminal. Not started: see `ARC-001` in [`planning/ISSUE_BACKLOG.md`](planning/ISSUE_BACKLOG.md).
