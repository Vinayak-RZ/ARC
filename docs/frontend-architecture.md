# Frontend architecture — Arc

How the page in `ui/` is built. Pages and addresses: [`ui-ia.md`](ui-ia.md). Look: [`design/DESIGN.md`](design/DESIGN.md).

## Stack

- FastAPI (`src/electrical_engineer/ui_server/`) serves the built page and JSON. It binds `127.0.0.1` only.
- Vite and React, rendered in the browser. Zustand (`ui/src/store.js`) holds the page, the open run and the layout.
- `@xyflow/react` for the canvases and the Map view, KaTeX for formulas. The Python side never imports them.
- Plain CSS with variables. Fonts (Geist and Geist Mono) ship with Arc. No Tailwind, MUI or Ant.

## Folders in `ui/src`

| Folder | What |
|--------|------|
| `shell/` | Frame: sidebar, top bar, search, resizable panels, server status |
| `pages/` | One file per page |
| `explore/` | Lessons. Each folder in `lessons/` registers itself. Rules: [`README.md`](../ui/src/explore/README.md) |
| `revision/` | Revision map, formula sheet, practice paper |
| `solve/` | Solve and Practise |
| `studio-engine/` | Circuit Studio, the small studios (`bench/`), the older teaching labs (`labs/`), and drawings of solved problems (`geometry/`) |
| `slots/` | Control, Digital and Signals studios, library, gallery, parts of a problem's page |
| `components/`, `units/`, `lib/`, `hooks/` | Shared parts |

Slots are a small registry of about 20 lines (`slots/registry.js`): `register(name, Component)` and `renderSlot(name, props)`.

## Rules

- Colours and sizes come from `tokens.css` and `tokens.js`. Keep `visual_kit/design_tokens.py` in step with them.
- A number is Verified only after the server agreed. Lessons, Signals Studio and the teaching labs also calculate in the browser, so that dragging is smooth. Those numbers stay unchecked until a solver on the server confirms them.
- The circuit contract is [`arc.circuit.v1.json`](../src/electrical_engineer/circuit/arc.circuit.v1.json): `graph.json` becomes a netlist, and a real SPICE program runs it.
- Heavy pages load when they are opened. Home does not load the canvases.
- Lessons done, questions to try again, panel sizes and the look are kept in the browser's local storage, not in the project.

## Must not

- A second agent loop or a chat in the page
- A bind to the local network
- A full schematic editor (`CD-KICAD`), or a circuit simulator of Arc's own (`CD-OWN-SPICE`)
- Generated images of circuits

## Tests

In `ui/`: `npm run test:unit` for the calculations and layouts, and `npm run test:e2e` for the browser tests, which need a running page.
