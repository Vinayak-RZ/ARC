# Pages and addresses

The map of Arc's page, as built in December 2026. How it looks is in [`design/DESIGN.md`](design/DESIGN.md). What should exist is in [`PRD.md`](PRD.md).

The page is a local workspace at `http://127.0.0.1:8765`. It is not a second agent and not a KiCad clone. It works without an assistant.

## Frame

- **Sidebar:** Home, Learn, Problems, Studios, Agents, Library, and Settings at the bottom. It folds to icons (Ctrl+B). On a phone it is a bar at the bottom.
- **Top bar:** the page's name, search, the repository link and the light/dark switch.
- **Search (Ctrl K):** pages, lessons, formulas and topics, saved problems, kinds of problem.
- **Strip at the top** when the local server stops. The page recovers by itself when it is back.

## Pages

| Page | Address | What is there |
|------|---------|---------------|
| Home | `?view=home` | Practise, Solve, worked examples, Continue working, lessons of the day, subjects, studios |
| Learn, semesters | `?view=learn` | Courses by semester |
| A course | `?view=learn&subject=<id>` | Notes, topics, lessons, practice, labs, links to its formula sheet and practice paper |
| Lessons | `?view=learn&tab=explore&focus=<lesson>` | The list, or one lesson |
| Revision map | `?view=learn&tab=revision&focus=<topic>` | Roadmap, Board, Map, Outline |
| Formula sheet | `?view=learn&tab=formulas&focus=<course>` | Prints, with a self-test |
| Practice paper | `?view=learn&tab=paper&focus=<course>:<number>` | Six questions; the number gives the same paper again |
| Problems | `?view=problems` | Every saved run |
| One problem | `?problem=<run id>` | Answer, then Work, Figures, Diagram, Activity; Parameters to change values and run again |
| Solve | `?view=solve&focus=<kind>` | One form per kind of problem, live answer |
| Practise | `?view=solve&focus=practice-<kind>` | A question with new numbers; `practice-again` for the ones that went wrong |
| Studios | `?view=studio&tab=<tab>` | `circuits`, `control`, `digital`, `signals`, and the small ones; `session=` or `run=` opens saved work |
| Library | `?view=library` | Reference tables, and your own books |
| Settings, Agents | `?view=settings&tab=<section>` | Appearance, shortcuts, agents, engines, data, about |
| Gallery | `?view=gallery` | Figures made by the engines; opened from search |

An address Arc does not know opens Home. `?view=workspaces` is an empty page with no link to it.

## A problem's page

- **Figures** and **Diagram** are offered only when they have something to show.
- Agents put a circuit on the page by writing `graph.json`, or a block diagram with `control_diagram.json`. Method: [`../skills/ui-diagrams/SKILL.md`](../skills/ui-diagrams/SKILL.md).
- The parts editor appears only while a circuit from a photo or a file waits to be confirmed. Confirm does not simulate.
- The assistant's `argument.md` is shown as text. It cannot turn `unchecked` into Verified.

## Limits of the canvas

Circuit Studio places up to 16 parts and 24 wires, on a 16px grid, with wires at right angles. It is not a schematic editor (`CD-KICAD`). Digital Studio holds up to 16 states and 32 transitions ([`../skills/ui-digital/SKILL.md`](../skills/ui-digital/SKILL.md)).

MATLAB is optional and reached through Arc. Do not tell students to add MATLAB MCP in the assistant.

## Accessibility

- Everything works from the keyboard, with a skip link and a visible 2px focus ring.
- Contrast is WCAG AA in light and dark. A word stands beside every status colour.
- Changes are announced in live regions. Each page has one `h1`.
- Reduced motion, text size and font are in Settings.

## Must not

Bind to `0.0.0.0`, call a language model from the browser, generate images of circuits, or show a control for something that does not exist.
