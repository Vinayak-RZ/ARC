# Arc — Agent instructions

This repository vendors [cursor-config-coding](https://github.com/Vinayak-RZ/cursor-config-coding) at `.cursor/` (rules, skills, MCP). Pin: see [`.cursor/VENDOR.md`](.cursor/VENDOR.md). Do not duplicate the shared SDLC in this file — point at skills by name.

Product: **Arc** — a UG EE co-solver (named workflows, simulators, persistent local UI) that can do the coursework an undergrad electrical engineer is asked to do. Public name is Arc; CLI remains `electrical-engineer` until a code rename.
GitHub: [`Vinayak-RZ/ARC`](https://github.com/Vinayak-RZ/ARC).

## What this repo is

A coding workspace for building and evolving that co-solver (analysis, circuits, signals, power, labs, and related undergrad EE workflows). Prefer deterministic tools and verified calculations over free-form LLM guesses when correctness matters. Authority: [`docs/PID.md`](docs/PID.md), [`docs/PRD.md`](docs/PRD.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Do not invent capability ids; use the registry in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) §0 or add a [`docs/CANNOT_DO.md`](docs/CANNOT_DO.md) row.

## Current status

A local workspace, installed from a clone: UI (lessons, revision map, practice, problems, studios), CLI, YAML runner, MCP, recipes, eval. No desktop installer yet. What works and what does not: [`docs/STATE_OF_ARC.md`](docs/STATE_OF_ARC.md). Authority remains [`docs/PID.md`](docs/PID.md), [`docs/PRD.md`](docs/PRD.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Proposed overlays **D19** (capability-first coverage) and **D20** (host loop + spawn; kernel persist/observe/hooks; local memory; BYO ingest). Providers (ngspice, YAML, FastAPI, …) are this-pass freezes, not the thesis. Do not invent EE capabilities that are not in those docs or in [`docs/CANNOT_DO.md`](docs/CANNOT_DO.md). This file is **coding SDLC**, not the student lab prompt.

---

# Coding — Agent Mode

**ponytail → nawab-plans (lite default in Plan mode) → spec-kit for greenfield → implement → validate → commit.**

- **Code:** read `.cursor/skills/ponytail/SKILL.md` before any edit (lazy senior ladder). Always-on: `ponytail.mdc`.
- **Plan mode:** load `nawab-plans` at **lite** unless asked for standard/project or the work is multi-package. Lite template: `.cursor/skills/nawab-plans/PLAN.template.lite.md`. See `planning.mdc`.
- **Greenfield / specs-first:** `speckit-*` after `.specify/` exists. Guide: [docs/cursor-config/SPEC_KIT.md](docs/cursor-config/SPEC_KIT.md) (pin **v1.0.6**).
- **graph-engineering:** only if named. Never auto-chain. Not graphify.
- **README:** `readme` router — this repo’s landing is product-readme (OSS co-solver); internals companion is `extensive-readme`.
- Inventory: [skills-manifest.json](skills-manifest.json)
- **Reference library:** curated open/factual EE data in `src/electrical_engineer/reference/data/`; retrieve via `electrical-engineer reference search|get` or MCP `arc_reference_search` / `arc_reference_get`. Agent skill: [`skills/reference/SKILL.md`](skills/reference/SKILL.md). Coverage and gaps: [`docs/reference/COVERAGE.md`](docs/reference/COVERAGE.md), [`docs/reference/GAPS.md`](docs/reference/GAPS.md). When a problem names a standard curve, conductor, IEEE case, or limit table, **look it up and cite** — do not assume constants.
- **Provenance honesty:** Never write `Web-verify:`, `web-verified`, or similar in answers/notes unless the same run has `evidence/web_sources.json` (or `host_submit.json`) with **URL + quoted snippet + timestamp** per claim source. Use `arc_reference_get` / `reference engine` for NEC/IEEE tables, then `arc_web_evidence_submit` when you need a verified label. Otherwise say **unverified (from memory)**. CLI gate: `electrical-engineer provenance audit <file>`.

## Studios

Every studio (Control, Digital, Signals, Circuit, syllabus simulators, lab collab) registers one `StudioSpec` in `src/electrical_engineer/studio_kernel/registry.py`; the MCP server builds its studio tools from that registry. To add or extend a studio, follow [`docs/studios/ADDING_A_STUDIO.md`](docs/studios/ADDING_A_STUDIO.md) and copy [`docs/studios/template/example_studio/`](docs/studios/template/example_studio/). Never import a studio by name in `mcp/server.py`.

## UI and visual design

**Start with [`docs/design/README.md`](docs/design/README.md).** It says which design applies to which page. New product pages use [Big colour](docs/design/big-colour/README.md); pages not moved over yet keep the current look.

For pages in the current look, product UI work must follow [`docs/design/DESIGN.md`](docs/design/DESIGN.md) (Learning Lab / Cobalt tokens) and the `.cursor/skills/product-thinking` skill before changing layout or copy. Encode tokens once in `ui/src/tokens.css` and `ui/src/tokens.js`; keep `src/electrical_engineer/visual_kit/design_tokens.py` aligned for matplotlib output.

## Architecture (when designing)

| Domain | Skill | Rule |
|--------|-------|------|
| Frontend / UI / Next.js | `frontend-architecture` | `frontend-architecture.mdc` |
| Backend / API / data | `backend-architecture` | `backend-architecture.mdc` |
| AI agents / LLM / tools | `agentic-system-design` | `agentic-systems.mdc` |
| Any major trade-off | `system-design-tradeoffs` | `trade-offs.mdc` |

For agent harness design, prefer `agentic-system-design` and the agent-patterns MCP ([docs/cursor-config/MCP_SETUP.md](docs/cursor-config/MCP_SETUP.md)). Config: `.cursor/mcp.json`.

## Git

Conventional commits after milestones (`git-commit-discipline.mdc`). Auto-push at **≥ 10** unpushed, or when asked.

## Companion repos

- [cursor-config-coding](https://github.com/Vinayak-RZ/cursor-config-coding) — source of the vendored `.cursor/`
- [cursor-config-buisness](https://github.com/Vinayak-RZ/cursor-config-buisness) — PM/GTM/research
- [cursor-config-design](https://github.com/Vinayak-RZ/cursor-config-design) — decks, video, visual
