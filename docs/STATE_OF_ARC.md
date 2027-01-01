# State of Arc

Last updated: 25 December 2026. What changed that day: [`updates/2026-12-25.md`](updates/2026-12-25.md).

This page says what works, what is partly done and what is missing. The counts come from the files. Commands to repeat them are at the end.

## In one paragraph

Arc is a local workspace for undergraduate electrical engineering. It has a page in the browser (`electrical-engineer ui`, on `127.0.0.1:8765` only), a command line, and an MCP server for coding assistants. All three use the same engines and the same saved runs. You install it from a clone. A desktop app for Windows, Mac and Linux is built for every change (`desktop/`), but it is not released yet. PyPI has an old version.

## What works

| Part | What is there |
|------|---------------|
| Lessons | 44, each learned by dragging, in `ui/src/explore/lessons/` |
| Revision map | 53 topics in nine areas, with four views (Roadmap, Board, Map, Outline). Every topic has a lesson and a practice question |
| Practice | 71 kinds of question with new numbers each time, a hint about the slip, and a list of questions to try again |
| Before an exam | A formula sheet per course with a self-test, and a numbered practice paper with answers on the last page |
| Solve with your own numbers | 36 kinds of problem, answered as you type, saved with the working |
| Problems | Saved runs. Values can be changed and run again. Circuits are drawn with their values |
| Circuit Studio | Place and wire, then simulate with ngspice, or with LTspice when ngspice is not installed. Imports `.asc`, `.cir`, `.net` and `.sp` |
| Control Studio | Block diagrams, step, Bode, root locus, Nyquist, Routh. Answers in about 0.1 s. A Live switch with sliders for the gains |
| Digital Studio | State machines, K-maps, hazards, counters, setup and hold |
| Signals Studio | Eight views, typed signals, workspaces with undo, readouts checked by a second solver; Build (blocks) and Music (an original tune through filters and a sampler) views |
| Machines Studio | An induction motor that lifts things on a rope: load it, stall it, swap its rotor, change its supply. Settled numbers are checked by a second method, and undo and agents work on the same motor. The transformer, generator and DC motor are small studies |
| Small studios | DC to DC, rectifiers, inverters, power line, Smith chart, bridges, circuit studies, meters |
| Search | Ctrl K finds pages, lessons, formulas, topics and kinds of problem |
| Library | Reference tables with units, notes and sources, and your own books |
| Recipes | 81 YAML workflows, run by `electrical-engineer run <id>` |
| MCP | 85 tools: 14 core and 71 from the studio registry |
| Shared work with an assistant | The student and the assistant edit the same circuit or diagram. A derived number is compared with the simulated one, and goes out of date after an edit |
| Known-answer tests | 60 tasks in `eval/gold/`, 31 of them circuits |

## Partly done

| Part | What is missing |
|------|-----------------|
| "Verified" on a saved problem | It means Arc ran the same solver again. That catches a changed file, not a wrong formula |
| LTspice | Import works on files. Running circuits on LTspice has not been tried with a real copy |
| MATLAB and Simulink | Optional, called by Arc itself. Tested with a stand-in, not with a licensed MATLAB. The Engines page does not detect it |
| Control Studio | With two or more sources, the step result is the sum of the response to each; if one cannot be added, only the first is shown and the page says why. Saturation runs as a gain of 1. Other nonlinear or sampled blocks give an error |
| Small studios | Numbers come from the usual formulas and are not checked a second way. The page says so |
| Lessons | They use simple models. Each says what it left out under "Show the maths" |
| Photo to netlist | A stub. You confirm the circuit, and nothing is simulated |
| Book search with figures and scans | Text and Markdown work. Page layout of scans does not |
| Progress memory | Lessons done and questions to try again are kept in the browser, not in the project |

## Not built

- Workspaces as folders you choose. The page exists and is empty
- Attaching a file to a problem
- An assistant inside Arc, and any sign of whether an outside one is connected
- A box on Home for typing a problem in words

The full list of limits is [`CANNOT_DO.md`](CANNOT_DO.md). The requirements with their status are in [`PRD.md`](PRD.md).

## Direction

Circuit Studio stays Arc's own screen in front of a real SPICE program: ngspice, or a copy of LTspice the student already has. Arc will not grow a circuit simulator of its own. The small built-in solver works out the textbook answer that SPICE is compared with (`CD-MNA`).

## How the parts connect

```text
Browser page, command line, MCP server
       → runner/execute.py and the recipes in workflows/
       → engines (ngspice or LTspice, python-control, pandapower, engines/solvers)
       → runs/<id>/ (numbers, plots, circuit, observations)
       → ui_server (127.0.0.1) → the page

Studios: studio_kernel/registry.py lists them once
       → the same tools for MCP, HTTP and the command line
       → sessions in .electrical-engineer/<studio>/
```

## Tests and CI

| Item | Count |
|------|-------|
| Python test files | 247 |
| UI unit test files | 50 |
| Browser test files | 47 |

CI (`.github/workflows/ci.yml`) is a quick check on Ubuntu: lint, an import, the UI build and the UI unit tests. The full Python tests, ngspice and the browser tests run on a developer's machine. The circuit tasks of `eval` need ngspice.

## Repeat the counts

Run these from the clone, in a POSIX shell.

```bash
electrical-engineer workflows | wc -l
electrical-engineer studio list
electrical-engineer hosts doctor
electrical-engineer eval
ls ui/src/explore/lessons | wc -l
find tests -name 'test_*.py' | wc -l
find ui/src -name '*.test.js' | wc -l
ls ui/e2e/*.spec.ts | wc -l
```

The report of 16 November 2026 that used to be here is in the Git history. Test results of that time are in [`TEST_REPORT.md`](TEST_REPORT.md).
