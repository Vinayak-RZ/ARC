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

- **Desk:** a 56px icon rail on the left. The crumb bar names Library and each area.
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
- Studio cards show a compact thumbnail (184px wide, 16:11) of the real studio on the left. The icon sits in a 26px tinted chip beside the title, one hue per studio. Large images above a card were tried and rejected: they push content down and read as a marketing page.
- Worked-example cards show the drawing at 2.4:1 over a title and subject.
- Product screenshots may carry window dots when they stand alone (Home studio row).

### Pills and badges

- Status pill above a heading (Home): hairline pill, a dot, a label and a monospace figure. It states a fact about this machine.
- Monospace (Geist Mono) for counts, course codes, engine counts and figures. Tabular numerals wherever numbers line up.

### Settings and Library

- Settings: left nav grouped Workspace, Connections, Product. Each section is a 12px card of rows (label and help on the left, control on the right). A copyable command is a 36px row with a Copy button.
- Library: tabs, then the same toolbar. Books are rows in a 12px panel with an icon chip, kind and subject, and a chapter count. An empty list is a dashed 12px box with one action.

### Studios

Circuit and Signals Studio are dense tools, so they use studio density: 32px controls instead of 36px, with the same 10px control radius, 12px surfaces and the same chevron on every select. Rules:

- One stylesheet, `ui/src/studio-align.css`, loaded by both studios, holds the shared field, select and button look. Studio CSS does not restyle a field again.
- Results are a flat hairline surface, never a filled cobalt box. Status chips use the product words: Verified, Unchecked, Checking.
- The canvas is the only place the grid texture may fill the whole region.
- Control and Digital Studio follow the same rules when they are finalized.

### Honesty rules

- No control implies something that does not work. Home has no free-text problem box: the server maps keywords to canned recipes and ignores the numbers typed, so it would present wrong answers as solved. Add one only when an agent is connected.
- Status words are only Verified and Unchecked.
- No workspaces, attachments, agent presence or global search UI until they exist.

## 7. Do's and Don'ts

### Do:

- **Do** keep cobalt as a trace, and save the solid fill for the one action.
- **Do** give a phone its own arrangement: bottom navigation, 44px targets, one column.
- **Do** put a word next to every success, warning, and critical color.
- **Do** keep the desk dense. 36px controls and 32px chips stay on wide screens.
- **Do** make every control in one row the same height.

### Don't:

- **Don't** look like a consumer course site with hero metrics, identical card grids, and a lesson buried under marketing. A row of example thumbnails is allowed because each one is a different real result.
- **Don't** use dark dashboards with purple gradients, glass panels, and glow.
- **Don't** squeeze a desktop table onto a phone until the words stack one letter wide.
- **Don't** ship navigation that only works with a pointer.
- **Don't** use a side stripe wider than 1px as decoration. A 2px mark is only an active indicator.
- **Don't** put a gradient on text, or a glass card behind a lesson.
