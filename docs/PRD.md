# Product Requirements Document — Arc

**Status:** Accepted product authority, December 2026. Supersedes the September 2026 public thesis in this file and in [`PID.md`](PID.md).  
**Date:** 2026-12-06  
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

The workspace has seven areas: Home, Learn, Problems, Studios, Workspaces, Agents, and Library. Settings is separate (**Built**). A visual gallery exists and is reachable from the command palette. It is not an eighth area.

### 3.1 Home

Home is the entry point. It is not a metrics dashboard and not a list of generic AI suggestions.

| Requirement | Status |
|-------------|--------|
| Heading and workspace positioning | **Built** |
| Universal composer for a natural-language problem | **Partial** — Ask and Solve create a problem. Build opens Studios. Agents opens Settings. |
| Domain inferred from the text, not required up front | **Built** |
| File and document attach on the composer | **Not built** — the control is visible and explains that the file was not attached |
| Composer knows the open workspace | **Not built** |
| Continue working | **Built** — four most recent distinct problems |
| Recent list in the sidebar | **Built** |
| Pinned workspaces | **Not built** |
| Learn, Solve, Build, and Agents entry points | **Built** |
| Featured engineering visualization | **Partial** — two light-theme studio stills, not a live view |
| Explore by engineering domain | **Built** — opens a Studio or Learn |

### 3.2 Learn

Learn is structured engineering knowledge and interactive exploration. It is not an AI tutor, a flashcard app, a quiz bank, or an automatic content generator.

The required model is subject, chapter, and topic, with search, a learning sequence, curated explanations, diagrams, references, and interactive visualizations whose parameters the student can change. Prerequisite links belong here when they earn their place.

| Requirement | Status |
|-------------|--------|
| Subject catalogue with chapters and topics | **Partial** — subjects, topics, notes, practice, and labs exist |
| Institution-independent structure | **Not built** — the catalogue is still organized as eight IIT Roorkee semesters. Semesters may remain an optional view. They are not the model. |
| Search across subjects and concepts | **Not built** |
| Prerequisite links | **Not built** |
| Curated chapter explanations with equations and figures | **Partial** — course notes ship for some subjects |
| Interactive concept visualizations tied to those explanations | **Not built** as a Learn feature. Studios cover some of the same phenomena separately. |
| Generic AI explanations, tutoring, flashcards, quizzes, exam prep | Out of product. **Not built**, and not a goal. |

### 3.3 Subject pages

A subject page is the hub for one engineering subject: overview, chapters, topics, interactive concepts, related Studios, related problems, references, and prerequisites. It is not a syllabus page for one university.

| Requirement | Status |
|-------------|--------|
| Overview, topic list, notes, practice, labs | **Partial** |
| Related Studios, problems, references, and prerequisites on the subject | **Not built** as a single hub |

### 3.4 Problems

A problem is a saved engineering artifact: statement, working, diagrams, numbers, plots, and the check. It is not a chat transcript.

| Requirement | Status |
|-------------|--------|
| Problem list and reopen | **Built** — every saved run, checked and unchecked |
| Statement, derivation, diagrams, numbers, and plots | **Partial** — the problem page shows the run the engines produced |
| Verification status | **Built** — `unchecked` or checked |
| Input attachments | **Not built** |
| Several saved attempts of one problem | **Not built** |
| Continue the same problem with an agent | **Partial** — an external agent can operate on a run through MCP. The page does not host that session. |
| Generic assignment writing and report generation | Out of product |

### 3.5 Studios

Studios are where a student builds, edits, and watches an engineering system. They favour direct manipulation and small experiments. They do not replace MATLAB, Simulink, LTspice, or industrial tools.

Preserve and extend: Circuit Studio, Control Studio, Digital Studio, DC–DC converters, rectifiers, inverters, machines, power systems, signals, Smith chart, and measurements. A Studio needs a canvas, editable parameters, live results, and a way to save only where that domain has them. Not every Studio needs every capability.

| Requirement | Status |
|-------------|--------|
| The studios named above | **Built** |
| Presets and example configurations | **Partial** |
| Save, load, and export of studio artifacts | **Partial** |
| Agent-editable studio operations | **Partial** — MCP and collab paths exist for some circuits and diagrams, not as one studio API |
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
| Connect Cursor, Claude Code, Codex, or ChatGPT desktop | **Partial** — Settings shows the local MCP and host-install commands. The window cannot see a live connection. |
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
| Bookmarks, saved visualizations, and reusable studio setups | **Not built** |

---

## 4. Behaviour across the workspace

| Requirement | Status |
|-------------|--------|
| Command palette | **Built** |
| Persistent sidebar navigation | **Built** |
| Keyboard shortcuts for navigation and the palette | **Partial** |
| Global search across problems, subjects, and artifacts | **Not built** |
| Autosave and undo on editable artifacts | **Partial** — some studios support edit and undo |
| Unsaved-change indication | **Partial** |
| Import and export of a project | **Not built** |
| Light and dark appearance | **Built** — one sidebar control. Default is light. |
| Accessible visualizations | **Partial** |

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
