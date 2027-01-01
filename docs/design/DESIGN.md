---
name: Learning
description: A calm technical notebook for learning one idea at a time.
colors:
  canvas: "#F4F6F8"
  surface: "#FFFFFF"
  surface-subtle: "#EBEFF4"
  surface-sunken: "#E1E7EE"
  border: "#D5DDE6"
  border-strong: "#BEC9D6"
  text-primary: "#1B2430"
  text-secondary: "#465568"
  text-muted: "#59697C"
  text-inverse: "#FFFFFF"
  cobalt: "#285FC5"
  cobalt-50: "#E8EFFF"
  cobalt-100: "#D5E2FF"
  cobalt-700: "#1D47A3"
  cobalt-800: "#173879"
  copper: "#E07A3F"
  success: "#1A6B45"
  warning: "#E0A526"
  critical: "#D0312D"
typography:
  display:
    fontFamily: "Geist, Inter, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 500
    lineHeight: 1.29
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Geist, Inter, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Geist, Inter, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.625
    letterSpacing: "normal"
  label:
    fontFamily: "Geist, Inter, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.45
    letterSpacing: "0.06em"
rounded:
  sm: "4px"
  md: "6px"
  inset: "8px"
  control: "10px"
  surface: "12px"
  full: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "32px"
  "7": "48px"
  "8": "64px"
components:
  button-primary:
    backgroundColor: "{colors.cobalt}"
    textColor: "{colors.text-inverse}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "#1F4FA8"
    textColor: "{colors.text-inverse}"
  chip-selected:
    backgroundColor: "{colors.cobalt-50}"
    textColor: "{colors.cobalt-700}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "28px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "36px"
---

> **This is the current look, not the new one.** New product pages use [Big colour](../../design-system/README.md). See [which design applies where](README.md).


# Design System: Learning

## 1. Overview

**Creative North Star: "The shift notebook"**

This is Cobalt UI used as a reading tool. Light mode is a cool-gray workspace with crisp white working surfaces; dark mode uses layered graphite with slate-blue edges. Cobalt marks where you are, what is selected, and the one button that moves you on. Copper and the category tints label areas. They do not compete with the action.

The system rejects consumer course sites with hero metrics, identical card grids, and a lesson buried under marketing. It also rejects dark dashboards with purple gradients, glass panels, and glow. Desktop stays dense. A phone rearranges the same pieces so a thumb can hit them.

**Key Characteristics:**

- Cool-neutral surfaces, one cobalt accent
- Sections, not floating cards (images are the one allowed exception, see Product surfaces)
- One filled primary button in a region
- Phone targets at 44px, desk controls stay compact
- A word beside every colored state

## 2. Colors

Cool-neutral structure, cobalt for intent, status hues only for outcome.

### Primary

- **Cobalt** (`#285FC5`): filled primary button, brand mark, focus, the active mark in navigation and charts.
- **Cobalt tint** (`#E8EFFF`): the core-idea block and a selected control.
- **Cobalt ink** (`#1D47A3`): accent text and links at any size.

### Secondary

- **Copper** (`#E07A3F`): the second category hue, for data and area tags. It is not a second action color.

### Tertiary

- **Success, warning, critical** (`#1A6B45`, `#E0A526`, `#D0312D`): outcome tags only, each with its tint and a word.

### Neutral

- **Canvas** (`#F4F6F8`): the page behind the workspace.
- **Surface** (`#FFFFFF`): sections and inputs.
- **Subtle surface** (`#EBEFF4`): rails, table headers, insets.
- **Ink** (`#1B2430`): primary text.
- **Secondary ink** (`#465568`) and **muted ink** (`#59697C`): support and metadata.
- **Line** (`#D5DDE6`): structure.

### Dark mode

- **Canvas** (`#111821`) with raised surfaces at `#1E2835` and `#293646`.
- **Text** (`#F2F5F9` primary, `#B8C4D3` body, `#A9B7C9` muted): maintain readable contrast across panels.
- **Cobalt** (`#8BB4FF`) for actions, selected controls, and links.
- **Status** (`#75D9A4` success, `#FFC17D` warning, `#FF928B` error) on dark tinted surfaces.

**The Trace Rule.** Cobalt is on every screen as a trace: current navigation, focus, a selected control. The solid fill is only the primary button, the brand mark, and a small badge.

**The One Action Rule.** At most one filled primary button in a region.

### Embedded Learn readers

Course notes, question banks, and interactive documents embedded in Learn use the same light and dark surface and cobalt tokens as the Arc shell. The shell's Automatic / Light / Dark setting controls embedded readers; an embedded document must not show a second independent theme control.

## 3. Typography

**Display Font:** Geist (Inter, then the system sans)
**Body Font:** Geist
**Label/Mono Font:** Geist for labels, Geist Mono for figures and code

**Character:** One technical sans. Weight and size carry hierarchy. No display face in a button or a label.

### Hierarchy

- **Display** (500, 28px, 36px line): the page title.
- **Title** (600, 20px, 28px line): section titles.
- **Body** (400, 16px, 26px line): lesson prose. Keep a reading measure near 65–75 characters on the desk.
- **Label** (600, 11px, uppercase, 0.06em tracking): crumbs, eyebrows, table headers. 11px is the floor, and only labels use it.

**The Weight Rule.** A key figure inside a sentence is weight 600, not a second color.

## 4. Elevation

Depth is tonal. Surfaces step from canvas to white to subtle gray. Sections have no shadow.

### Shadow Vocabulary

- **Menu** (`0 1px 2px rgba(32, 32, 32, 0.04), 0 4px 12px rgba(32, 32, 32, 0.05)`): popovers and floating bars only.

**The Flat Section Rule.** A lesson block does not lift. If it needs a shadow, it is a menu, not content.

## 5. Components

### Buttons

- **Shape:** 10px corners (the control radius).
- **Primary:** cobalt fill, inverse text, 36px tall on the desk, the same height as every field. On a phone the lesson's main button grows to a 44px thumb target.
- **Hover / Focus:** fill deepens to `#2459C9`. Focus is a 2px cobalt ring.
- **Secondary:** white, 1px line, ink text.

### Chips

- **Style:** subtle gray fill, 10px corners, 32px on the desk. Non-interactive tags are pills (999px).
- **State:** pressed chips use the cobalt tint, a cobalt-200 line, and cobalt ink. On a phone, chips are at least 44px tall.

### Cards / Containers

- **Corner Style:** 12px for a surface, 8px for an inset (a thumbnail inside a card).
- **Background:** white section on the canvas.
- **Shadow Strategy:** none.
- **Border:** 1px line.
- **Internal Padding:** 24px on the desk, 16px on a phone.

### Inputs / Fields

- **Style:** 36px, 1px line, 10px corners, white fill. 44px tall on a phone.
- **Focus:** cobalt line plus the focus ring.

### Navigation

- **Desk:** a 200px sidebar on the left with an icon and a name for every page. It collapses to a 54px icon rail (button at the top, or Ctrl+B) and remembers the choice. The top bar names the page and holds the repository link and the light/dark switch at its right end.
- **Phone:** the rail moves to the bottom and gains word labels for Library and each area that has lessons. The crumb keeps Library, the current area, and the page name. It wraps instead of clipping. Targets are at least 44px. The bottom bar clears the home-indicator inset.

### Lesson outline

On the desk, the outline sticks beside the reading. On a phone it becomes one horizontal row of section links above the lesson, with the selected section on a cobalt tint. No side stripe.

## 6. Product surfaces (revision, Dec 2026)

Home, Learn, Problems, Studios, Library and Settings share one vocabulary. A new page uses these parts and invents none.

### Tokens

| Token | Value | Use |
|---|---|---|
| `--rv-radius-surface` | 12px | panels, cards, tables, dialogs |
| `--rv-radius-control` | 10px | fields, buttons, segmented groups, chips |
| `--rv-radius-inset` | 8px | thumbnails and code blocks inside a surface |
| `--rv-control-h` | 36px | every field, select, button and segmented group |
| `--rv-page-gap` | 20px | vertical rhythm between regions of a page |

These live in `ui/src/revamp.css`. Use them. Do not write a raw radius or height in a page.

### Page frame

- The top bar owns the page title. A page does not repeat it. Each page has one visually hidden `h1` (PageHeader).
- Content starts 24px below the bar and fills the width. Home may add a visible display heading because it is the front door.
- A faint 48px line grid fades out behind the top 220px of a page (340px on Home). It is the only texture. It never sits behind content that has to be read.

### Toolbar

One row: search field (flex, up to 420px), a segmented status control, selects, then the one primary action pushed to the end. Everything is 36px. The segmented control shows counts in tabular figures. The `/` key focuses search.

### Table (Problems is the reference)

- One rounded 12px table with a single sticky header, 44px tall, 12px labels.
- Rows have 15px above and below (about 58px), 20px left padding, a hairline between rows and a soft hover.
- Rows are grouped by time (Today, This week, Earlier). The group label is an 11px uppercase row with a monospace count. It is not a separate table.
- Repeated runs of one problem collapse to one row with a ×N count.
- Subject is a colored dot and a plain label. Status is the only filled badge: Verified (green tint) or Unchecked (amber tint). Both words always shown.

### Cards and images

- A card is a 12px surface with a hairline and no shadow. Hover changes the border to cobalt and lifts 2px. Reduced motion turns the lift off.
- Home, top to bottom: the heading with **Practise** and **Solve with your own numbers**, four worked examples, **Continue working** beside four lessons of the day, the subjects in one row, and four studios. Before the first setup, **Get started** is the filled button; afterwards Practise is.
- Studio cards show a compact thumbnail (184px wide, 16:11) of the real studio on the left. The icon sits in a 26px tinted chip beside the title, one hue per studio. Large images above a card were tried and rejected: they push content down and read as a marketing page.
- Worked-example cards show the drawing at 2.4:1 over a title and subject.
- Product screenshots may carry window dots when they stand alone (Home studio row).

### Pills and badges

- Status pill above a heading (Home): hairline pill, a dot, a label and a monospace figure. It states a fact about this machine.
- Monospace (Geist Mono) for counts, course codes, engine counts and figures. Tabular numerals wherever numbers line up.

### Settings and Library

- Settings: left nav grouped Workspace, Connections, Product. Each section is a 12px card of rows (label and help on the left, control on the right). A copyable command is a 36px row with a Copy button.
- Library: tabs, then the same toolbar. Documents are rows in a 12px panel with an icon chip, a title, and subject and file type. A row opens the document in the PDF reader. A dashed 12px box below the list takes dropped files, and it is larger when the list is empty.

### Studios

Circuit and Signals Studio are dense tools, so they use studio density: 32px controls instead of 36px, with the same 10px control radius, 12px surfaces and the same chevron on every select. Rules:

- One stylesheet, `ui/src/studio-align.css`, loaded by both studios, holds the shared field, select and button look. Studio CSS does not restyle a field again.
- Results are a flat hairline surface, never a filled cobalt box. Status chips use the product words: Verified, Unchecked, Checking.
- The canvas is the only place the grid texture may fill the whole region.
- Control and Digital Studio follow the same rules when they are finalized.
- **Sidebar:** on a window narrower than 1600px, studios open with the sidebar as icons, so the drawing gets the room. The student's own choice is remembered, separately for studios and for the other pages.
- **Results first:** Simulate shows the numbers at once and draws a plot when its tab is opened. While it works, the chip says Checking. After an edit, old results are marked out of date.
- **Live (Control Studio):** a switch in the toolbar, off until chosen and then remembered. It simulates after every change and adds a slider under each gain. A drag is saved once, so one Undo takes it back.

**Small studios** (the transformer, generator and DC motor in Machines, power, Smith chart, bridges, circuit studies, meters) share one page, `ui/src/studio-engine/bench/`:

- Values on the left (340px), the result on the right. Every value has a plain name, its unit, a field and a slider with real limits. Sliders move in equal ratios when a value spans decades.
- The result starts with one large number, then a few others, then one sentence about what they mean, then the drawing.
- While the typing is not a number yet, the last good answer stays.
- The foot links to the matching lesson and practice question, and says that the numbers were not checked a second way.
- Names, units, ranges and sentences live in one table, `fields.js`.

### Drawings of solved problems

- Every symbol sits in one table with its terminals (`ui/src/studio-engine/geometry/shapes.js`). A wire ends exactly on a terminal.
- A router keeps wires out of parts and nets apart. Two nets may cross straight over. They never touch or run on top of each other.
- The given values stand on the parts, and the unknown is marked.
- A tab with nothing behind it is not offered: Figures shows only when there is a figure, Diagram only when there is a drawing.
- `drawings.test.js` checks every drawing Arc can make.

### Resizable panels

Side-by-side and stacked regions are user-resizable; the layout defaults are unchanged until someone drags. Code: `ui/src/shell/useResizable.js` (state, clamping, persistence) and `ui/src/shell/Splitter.jsx` (the handle). No splitter library.

- **Where:** Control Studio (palette, results; results height under 1200px), Circuit Studio (inspector, waveform dock, lab activity column), Digital Studio (palette, sequential parameters, results), Signals Studio (parameters), Learn (topics column, revision outline panel), Problem parameters drawer, teaching-lab controls, Home quick-access column. Not resizable: icon rail, top bar, table columns, Settings nav, Library, gallery.
- **Handle:** an 8px hit area centred on the existing hairline, invisible at rest. On hover (after 120ms), keyboard focus or drag it shows a 2px cobalt line (`--ee-color-primary`) and a `col-resize` / `row-resize` cursor. It never covers more than its own 8px, and it is absent where the layout collapses to one column.
- **Behaviour:** `role="separator"` with `aria-orientation`, `aria-valuenow/min/max` and a label such as "Resize results panel". Drag updates a CSS variable on the layout container (no React state per move). Arrow keys move 16px, Shift+arrow 64px, Home and End jump to the limits. Double-click or Enter restores the default.
- **Limits:** every panel has a minimum (240-360px for side panels, 160-240px for docks) and the remaining region keeps its own (the Control canvas never drops below 360px). Sizes re-clamp when the window shrinks.
- **Persistence:** per browser in `localStorage` under `arc.layout.<surface>.<panel>` (for example `arc.layout.control.results`), stored in px. A collapsed dock is not resizable.

### Graphs and maps (the revision map is the reference)

The revision map has four views of the same 53 topics. The choice is remembered, and the open topic stays open when the view changes.

| View | What it is | Phone |
|---|---|---|
| Roadmap (default) | One line down the page with nine numbered stages. A stage's topics branch off to one side. On the other side stand what it builds on and one lesson to try, the first one not finished | yes |
| Board | All topics on one page in three columns (Foundations, Core, Applied). Selecting one draws its direct links | no |
| Map | The graph described below | no |
| Outline | A list by semester and course | yes |

Rules for the Roadmap and the Board:

- **Stages follow need.** No stage needs a later one, and a topic comes after everything it needs. `roadmap.test.js` checks it.
- **Topics sit side by side** in a stage, so the page stays short.
- **Selecting a topic** numbers the topics that lead to it, marks the next ones, fades the rest, and opens the details in a panel at the side. The panel comes up from the bottom under 1100px. Esc closes it.
- **Names are readable:** 14px or more for a topic, 17px for a stage.
- Below 900px only the Roadmap and the Outline are offered.

The rest of this section is about the **Map**, the first graph surface. It went through seven visual rounds with the owner, and what survived is below. A new graph or diagram surface starts from these rules.

![Revision map, Map view in full screen, December 2026. Topic names are larger now, and the area chips have no counts](../images/revision-map/revision-map-full-screen.png)

**Principles**

1. **A tool, not a game.** Round nodes and a tactile camera are welcome. Levels, XP, mastered and shaky states, and a dark "arcade" board were tried and removed. The map states facts about the curriculum and keeps no score.
2. **Same colours as the app.** The board is a white 12px surface with a faint dot grid. Stripes use the soft surface. Cobalt marks only the selected concept, the links traced from it, and the one active control. A warm "paper" board was tried and rejected because it fought the rest of the product.
3. **Structure before physics.** Layout is deterministic: the same data always gives the same picture. A force simulation was tried first and rejected because concepts drifted into random clumps. The layout has vertical hierarchy only, never horizontal:
   - Top: a shared trunk of full-width stripes (Foundations, Core ideas). Inside a stripe, concepts group by area under a captioned rule.
   - Below: one box per area. All boxes in a row start on one line, rows wrap, each row is centred.
   - Inside any group, rows follow prerequisite depth (a prerequisite is always above what depends on it) and are ordered to keep links short. A wide row wraps at 2 columns in the trunk and 3 in a box.
4. **Calm by default.** At rest only short links between neighbours of the same area show. Hover draws nothing and shows no text. Selecting a concept traces what it builds on and leads to. "Show all links" is the opt-in for everything. Topic names are 14px in the ink colour, on up to three lines. They follow zoom: hubs always, the rest from about 58 percent zoom or when an area is focused, none below 42 percent. The help button explains the board in one line and lists the keys. There is no intro card.
5. **Click means go there.** Selecting a concept flies the camera to it at no less than 100 percent zoom and opens its box beside it, clear of the node label. Closing the box, clicking empty board or pressing Esc flies back to where the reader was. Area chips fly to that area's box and dim the others.
6. **Words a student uses.** No graph jargon on a control. "All courses", "Show all links", "Full screen". Controls that only matter when something is selected were removed rather than shown.
7. **A button looks like a button.** An icon alone was not found. Full screen is a labelled, tinted button.
8. **Full screen is the board.** It hides the toolbar and keeps only the area chips, with "Exit full screen" at the right end of that row.
9. **The box leads with the formulas.** Revision means formulas, so the box opens on rendered formulas and key results (KaTeX), then Idea, Remember and Watch out, then actions, then the folded Needs and Unlocks lists.

**Parts**

| Part | Spec |
|---|---|
| Board | 12px surface, `--ee-color-surface-card`, 1.3px dots at 26px spacing, no shadow |
| Stripe | full width, hairline top border, every second one `--ee-color-surface-soft`; label is 11px, 600, 0.06em, uppercase, with a numbered circle |
| Group caption | 12px, 600, uppercase, area dot, count, and a 2px rule in the area hue at 55 percent |
| Area box | 12px radius, 1px border and 5 percent fill in the area hue (translucent so links show through), title row 46px, minimum width 280px |
| Concept node | circle, radius 15 to 29 by number of links (hubs are bigger), filled with the area hue, white line icon per area, 14px label under it, at most 126px wide |
| Selected node | 3px surface gap then a 2.5px cobalt ring, scale 1.14 |
| Link | straight, 1px grey at rest, 2px cobalt when traced, arrowhead on the concept that depends on it. Solid means needs, dashed means also helps |
| Area chip | 28px pill, dot, name; pressed fills with the area hue |
| Legend | small surface, top right, two lines of text |
| Box | 12px radius, no visible scrollbar, two columns when 520px or wider, one column below |

Area hues (light): Mathematics `#6c5ba8`, Electronics `#1f8584`, Signals `#d9692f`, Circuits `#285fc5`, Control `#c2413b`, Machines `#3f8a4b`, Power systems `#c08a12`, Measurements `#59697c`, Power electronics `#8a5a3c`. Dark theme uses lighter tints of the same hues. Hue is a category, never a status.

**Spacing:** column pitch 132px, row pitch 122px, gap between groups 52px, box padding 26px, stripe label row 52px. Change these in `LAYOUT` and `layout()` in `ui/src/revision/graph.js`, not per node.

**How it got here** (so the same mistakes are not repeated)

| Round | Change | Why |
|---|---|---|
| 1 | Cards in semester columns, side panel | Read as a poster. Semesters are not how a student thinks about a formula |
| 2 | Round nodes, popover beside the node | The side panel only had content after a click |
| 3 | Dark game board with levels and mastered or shaky states | Too gimmicky and generic. The mechanics were dropped, the feel kept |
| 4 | Warm paper board, straight links, full screen | Palette did not match the product |
| 5 | Knowledge-graph look: sized nodes, arrows, area chips, wide rounded popover | This is the look the owner chose to keep |
| 6 | Vertical tiers, then area territories | Everything was thrown at the reader at once |
| 7 | Structured grouped layout, design-system colours, plain-word controls, zoom to click | Physics scatter and jargon controls |
| 8 | Roadmap and Board added, Roadmap first; larger names; intro card and chip counts removed | A graph is hard to read as a plan, and hard to use on a phone |

**Don't, on a graph surface**

- Don't draw anything on hover. Stray lines and reason text on the board were reported as a bug.
- Don't leave text on the canvas. A link's reason belongs in its popover.
- Don't use curved links, a horizontal hierarchy, a dark board, or per-user progress marks. (The Roadmap offers the first unfinished lesson of a stage. It shows no mark.)
- Don't hide the only way to leave a mode. Full screen always shows Exit.
- Don't put a sticky bar over content without covering the page padding above it.

### Drawings and figures of a solved problem

- `visual_kit/drawings.py` lists the parts and the wires; `studio-engine/geometry` places symbols, routes wires and puts the words where they cover nothing. A dot is a joint, a plain crossing is not.
- Given values stand on the parts ("R1 = 100 Ω"). What the problem asks for is cobalt and reads "Rx = ?". A value the problem does not give is left out.
- `visual_kit/figures.py` makes curves from the numbers of the problem only. Work and Activity are always offered; Figures and Diagram only when they have something.
- After a change run `python tests/unit/test_drawings.py`, then `npm run test:unit`: it reads every rendered drawing back and checks that the lines join what they name.

### Honesty rules

- No control implies something that does not work. Home has no free-text problem box: the server maps keywords to canned recipes and ignores the numbers typed, so it would present wrong answers as solved. Add one only when an agent is connected. Solving with your own numbers uses a form for each kind of problem instead.
- Status words are only Verified and Unchecked (Checking while a result is on its way).
- No workspaces, attachments or agent presence until they exist. Search (Ctrl K) finds pages, lessons, formulas, topics, saved problems and kinds of problem.

## 7. Do's and Don'ts

### Do:

- **Do** keep cobalt as a trace, and save the solid fill for the one action.
- **Do** give a phone its own arrangement: bottom navigation, 44px targets, one column.
- **Do** put a word next to every success, warning, and critical color.
- **Do** keep the desk dense. 36px controls and 32px chips stay on wide screens.
- **Do** make every control in one row the same height.
- **Do** give a graph one deterministic, structured layout with vertical hierarchy and quiet defaults (see Graphs and maps).

### Don't:

- **Don't** look like a consumer course site with hero metrics, identical card grids, and a lesson buried under marketing. A row of example thumbnails is allowed because each one is a different real result.
- **Don't** use dark dashboards with purple gradients, glass panels, and glow.
- **Don't** squeeze a desktop table onto a phone until the words stack one letter wide.
- **Don't** ship navigation that only works with a pointer.
- **Don't** use a side stripe wider than 1px as decoration. A 2px mark is only an active indicator.
- **Don't** put a gradient on text, or a glass card behind a lesson.
- **Don't** draw on a graph at hover, show scores or levels, or use a dark game board.
