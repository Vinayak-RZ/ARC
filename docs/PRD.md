# Product Requirements Document — Arc

**Status:** Accepted product authority, December 2026. Supersedes the September 2026 public thesis in this file and in [`PID.md`](PID.md).  
**Date:** 2026-12-06. Status column last checked 2026-12-25.  
**Licence of this product’s code:** Apache License 2.0  
**How the engine is built:** [`ARCHITECTURE.md`](ARCHITECTURE.md). That document may still use internal architecture language. It is not the product name.

Each requirement below is marked **Built**, **Partial**, or **Not built**. **Partial** means a real slice exists and the rest of the requirement does not.

---

## 1. Thesis

**Arc is a local-first Electrical Engineering Workspace.**

A student can learn a concept, explore it, solve a problem, build or change a model, simulate it, inspect the result, work with an agent on that same work, save it, and come back. The product is useful with no agent connected. It is more capable when Cursor, Claude Code, Codex, or ChatGPT desktop is connected.

Arc is not a chatbot, a generic learning notebook, a learning-management system, a report generator, a research-grade simulator, or a university-specific application.

| Field | Requirement |
|-------|-------------|
| Name | **Arc** |
| One-liner | Your Electrical Engineering Workspace. |
| Supporting line | Learn, solve, simulate and build — for Electrical Engineering. |
| CLI | `electrical-engineer` (**Built**) |
| Repo | `Vinayak-RZ/ARC` |
| Licence | Apache-2.0. No commercial textbooks in git. |
| Platform now | Local server and UI on `127.0.0.1` (**Built**) |
| Unverified numbers | Exact token `unchecked`. The interface may say Unchecked. A checked result may be shown as Verified. Do not invent a second verification scheme. |

---

## 2. Users

**Built as the audience the current content serves.** Undergraduate electrical engineering students, including students doing assignments, labs, and projects. Independent learners on the same material. People experimenting with small electrical systems. Developers who connect an agent to engineering tools.

The first catalogue may follow IIT Roorkee electrical engineering. The product model must not require that institute. Semester numbers, institute names, and institute navigation are not the architecture.

**Not the product.** Faculty tools. A postgraduate promise. Live plant control. Civil, mechanical, or manufacturing work. Generic exam coaching.

---

## 3. Areas

The workspace has seven areas: Home, Learn, Problems, Studios, Workspaces, Agents, and Library. Settings is separate (**Built**). Workspaces is not in the sidebar yet, because its page is empty. A visual gallery exists and is reachable from the command palette. It is not an eighth area.

### 3.1 Home

Home is the entry point. It is not a metrics dashboard and not a list of generic AI suggestions.

| Requirement | Status |
|-------------|--------|
| Heading and workspace positioning | **Built** |
| Universal composer for a natural-language problem | **Not built** — an earlier box matched words to stock examples and ignored the numbers, so it was removed. Buttons for Practise and for Solve with your own numbers take its place. Free text needs a connected agent. |
| Domain inferred from the text, not required up front | **Partial** — the command line and MCP do it. The page does not. |
| File and document attach on the composer | **Not built** |
| Composer knows the open workspace | **Not built** |
| Continue working | **Built** — up to five recent distinct problems, unfinished lessons, and practice questions to try again |
| Recent list in the sidebar | **Not built** — removed; Continue working on Home has it |
| Pinned workspaces | **Not built** |
| Learn, Solve, Build, and Agents entry points | **Built** |
| Lessons on Home | **Built** — four a day, each from a different area |
| First-start steps | **Built** — at most three: name and semester, favourite subjects, and a check of the computer with a lesson to start on. Every step can be skipped. They fit Home, Learn and Studios to the student, and Settings can change the answers or open the steps again. They replace the setup guide, which no page opened any more. |
| Featured engineering visualization | **Partial** — four studio stills, not a live view |
| Explore by engineering domain | **Built** — opens a Studio or Learn |

### 3.2 Learn

Learn is structured engineering knowledge and interactive exploration. It is not an AI tutor, a flashcard app, a quiz bank, or an automatic content generator.

The required model is subject, chapter, and topic, with search, a learning sequence, curated explanations, diagrams, references, and interactive visualizations whose parameters the student can change. Prerequisite links belong here when they earn their place.

Practice questions with worked-out answers are in the product since December 2026. They come from the solvers, with new numbers each time, and not from an AI or a stored bank.

| Requirement | Status |
|-------------|--------|
| Subject catalogue with chapters and topics | **Partial** — subjects, topics, notes, practice, and labs exist |
| Institution-independent structure | **Not built** — the catalogue is still organized as eight IIT Roorkee semesters. Semesters may remain an optional view. They are not the model. |
| Search across subjects and concepts | **Partial** — Ctrl K finds lessons, topics, formulas and kinds of problem, not course notes |
| Prerequisite links | **Built** — the revision map: 53 topics, four views, a path of what to review first |
| Curated chapter explanations with equations and figures | **Partial** — course notes ship for some subjects |
| Interactive concept visualizations tied to those explanations | **Built** — 44 lessons by dragging. Every topic on the revision map has at least one |
| Practice questions, checked by the solvers | **Built** — 71 kinds, with a hint about the slip |
| Formula sheet and practice paper for a course | **Built** — both print. A paper needs a course with at least four kinds of question |
| Generic AI explanations, tutoring, flashcards, AI-written quizzes, exam coaching | Out of product. **Not built**, and not a goal. |

### 3.3 Subject pages

A subject page is the hub for one engineering subject: overview, chapters, topics, interactive concepts, related Studios, related problems, references, and prerequisites. It is not a syllabus page for one university.

| Requirement | Status |
|-------------|--------|
| Overview, topic list, notes, practice, labs | **Partial** |
| Related lessons and revision topics, with their prerequisites | **Built** |
| Related Studios, problems and references on the subject | **Partial** — lessons and topics link to them. There is no single hub |

### 3.4 Problems

A problem is a saved engineering artifact: statement, working, diagrams, numbers, plots, and the check. It is not a chat transcript.

| Requirement | Status |
|-------------|--------|
| Problem list and reopen | **Built** — every saved run, checked and unchecked |
| Statement, derivation, diagrams, numbers, and plots | **Partial** — the problem page shows the run the engines produced |
| Verification status | **Built** — `unchecked` or checked |
| Solve with your own numbers, with no agent | **Built** — 36 kinds of problem, a live answer, and the working once saved |
| Change the values and run again | **Built** — it saves a new run |
| Input attachments | **Not built** |
| Several saved attempts of one problem | **Not built** |
| Continue the same problem with an agent | **Partial** — an external agent can operate on a run through MCP. The page does not host that session. |
| Generic assignment writing and report generation | Out of product |

### 3.5 Studios

Studios are where a student builds, edits, and watches an engineering system. They favour direct manipulation and small experiments. They do not replace MATLAB, Simulink, LTspice, or industrial tools.

Preserve and extend: Circuit Studio, Control Studio, Digital Studio, DC–DC converters, rectifiers, inverters, machines, power systems, signals, Smith chart, and measurements.

Circuit Studio is Arc's own screen in front of a real SPICE program: ngspice, or a copy of LTspice the student already has. Arc does not write a circuit simulator of its own.

A Studio needs a canvas, editable parameters, live results, and a way to save only where that domain has them. Not every Studio needs every capability.

| Requirement | Status |
|-------------|--------|
| The studios named above | **Built** |
| Presets and example configurations | **Partial** |
| Save, load, and export of studio artifacts | **Partial** — Control, Digital and Signals keep sessions with undo and export. A circuit is saved with its run |
| Import a circuit from LTspice or ngspice | **Built** — unsupported parts are listed |
| Agent-editable studio operations | **Built** for Circuit, Control, Digital and Signals, through one studio registry. The small studios are calculations |
| Standardized persistence into a workspace folder | **Not built** |

### 3.6 Laboratories and engineering exploration

Two kinds of exploration belong in the product.

Practical laboratories: an experiment with a diagram, adjustable parameters, waveforms, measurements, and a link back to the concept. **Partial** — rectifier, converter, protection, and compensator labs exist. They are not a general experiment catalogue.

Independent engineering exploration: phenomena, demonstrations, and small challenges that are not a university lab manual. **Not built.** A reference visualization was named by the product owner and is not in the repo. Do not invent that demonstration.

Automatic lab reports and viva scripts are out of product.

### 3.7 Workspaces

A workspace is a persistent place for related problems, studio artifacts, simulations, notes, documents, and agent activity. It maps to a real directory the student can open in the file manager. Arc must not trap that work in a private format. Internal indexes stay separate from the student’s files.

| Requirement | Status |
|-------------|--------|
| Workspaces entry in the navigation | **Built** in the desktop app. A plain browser shows no entry. |
| Create, open, and reopen a workspace | **Built** — pick a folder; recent folders are remembered |
| Bind a workspace to a filesystem directory | **Built** |
| List and organize artifacts in that directory | **Partial** — lists, searches and filters PDFs, notes and Arc results. No moving or renaming. |
| Notice files changed outside Arc | **Built** — the list and the open file refresh within about two seconds |
| Read a PDF and send a passage or region to a recipe or studio | **Partial** — ten recipes and two studios. The student confirms every value. No OCR: a scan needs its values typed in. |
| Save results beside the PDF without changing it | **Built** — `<name>.pdf.arc.json`, and runs under `Arc/runs/` |
| Templates, version history, and linked projects | **Not built** |

Only runs started from a PDF in a workspace are saved in its folder. Problems started on Home, and full studio sessions, still go to Arc's own `runs/`. How to run the desktop app: [`desktop/README.md`](../desktop/README.md).

### 3.8 Agents

An agent should be able to take the same supported engineering actions as the student, through operations rather than by pretending to click. External agents connect over MCP. An assistant inside Arc uses those same operations later. Do not build that assistant before the operations exist.

The first collaboration story does not require many autonomous specialists.

| Requirement | Status |
|-------------|--------|
| Connect Cursor, Claude Code, Codex, or ChatGPT desktop | **Partial** — the Agents page has the steps for each, and `hosts install` writes the settings. The window cannot see a live connection. |
| Read and write supported artifacts, run a simulation, read verification | **Partial** — named workflows and MCP tools do this for supported runs |
| Permissions: read, write, simulate, and folder scope, with confirmation before destruction | **Not built** |
| A visible record of what the agent changed, which tool ran, and what was verified | **Partial** — a run keeps evidence and some lab history |
| Integrated in-app assistant | **Not built** |
| “Agents online” presence | **Not built**, and not a goal until a real session signal exists |

### 3.9 Library

The library keeps reusable engineering material: references, notes, saved configurations, and workflows. It is not a generic file cabinet.

| Requirement | Status |
|-------------|--------|
| Inventory and rights-confirmed ingest of a local PDF, Markdown, or text file | **Partial** — add several files, search inside them, and read them. A document cannot be removed, and a scan cannot be searched. |
| Reference tables with units, notes and sources | **Built** |
| Bookmarks, saved visualizations, and reusable studio setups | **Not built** |

---

## 4. Behaviour across the workspace

| Requirement | Status |
|-------------|--------|
| Command palette | **Built** |
| Persistent sidebar navigation | **Built** |
| Keyboard shortcuts for navigation and the palette | **Partial** |
| Global search across problems, subjects, and artifacts | **Partial** — pages, lessons, formulas, topics, saved problems and kinds of problem. Studio sessions are not found |
| Autosave and undo on editable artifacts | **Partial** — some studios support edit and undo |
| Unsaved-change indication | **Partial** |
| Import and export of a project | **Not built** |
| Light and dark appearance | **Built** — a switch in the top bar. Settings also has "same as system", font, text size and motion. Default is light. |
| Accessible visualizations | **Partial** |
| Recovery when the local server stops | **Built** |

---

## 5. Platform

Arc runs on the student’s machine. Basic use does not require an account.

| Requirement | Status |
|-------------|--------|
| Local execution and local storage | **Built** |
| Offline use of installed engines and saved work | **Partial** — missing engines stay `unchecked` |
| Open a project directory and let an agent read permitted files there | **Partial** — the student can open one in the desktop app (§3.7). Agents have no access to it. |
| Native Windows and Linux packaging | **Not built** |
| Optional cloud sync | **Not built**, and it must not become required |

---

## 6. What Arc will not become

A generic chatbot. A generic AI notebook. A generic LMS. A document factory. A replacement for professional simulators. A social network. An agent marketplace. An application that only makes sense at one university.

---

## 7. Success

The product succeeds when a student can do all of the following on one piece of work:

1. Understand the concept.
2. Explore it interactively.
3. Solve a related problem.
4. Build or change a model.
5. Simulate it and inspect the result.
6. Do that with an agent on the same artifact.
7. Save it in a project directory they own.
8. Come back and continue.

Steps 1–5 are **Partial** today. Step 6 exists only for supported MCP workflows, not as workspace collaboration. Steps 7–8 are **Partial**: they work in the desktop app for runs started from a PDF in a workspace. The eight steps are **Not built** as one path.

---

## 8. Order of work

This is not a second specification. Build persistent artifacts and a real workspace directory before a project-management layer. Expose engineering operations before an in-app assistant. External agents and that assistant must call the same operations. Keep Learn as a subject catalogue with interactive visualizations, not as a tutoring product.

The holding list of issues not yet filed is [`docs/planning/ISSUE_BACKLOG.md`](planning/ISSUE_BACKLOG.md).
