# Generator 001 — Home and shell

Not a score. The next pass is an evaluator, looking at the live Home page.

Touched: `ui/src/pages/HomePage.jsx`, `ui/src/shell/Sidebar.jsx`, `ui/src/store.js`, `ui/src/tokens.css`, `ui/e2e/home-packs.spec.ts`.

- Sidebar no longer claims a coding agent is connected. The item opens Settings and reads "Connect an agent".
- First visit at 1280px and wider leaves the sidebar expanded. A stored choice still wins.
- Removed the recipe-count grid. Pack chips still filter examples.
- Continue uses the same rows as Learn.
- "You and the agent" states the three beats and opens the real `rlc-step` example. No clip embedded.

Left for the next review: other labs do not yet tell this handoff. Problem page was not restyled.
