# Backend audit notes

What still needs work in the Python backend (HTTP server, MCP server, studio
sessions, workflow runner and document search).

Paths are under `src/electrical_engineer/`. Line numbers are approximate and will
move as the code changes. Unless marked "by reading", each problem was reproduced
on Windows with Python 3.12 at commit `da07fd38`, then checked again by reading the
newer code. Problems that have been fixed since then are not listed.

## Fix first

### "Accept simulated" fails after changing the answer
`collab/lab_verify.py:417` passes `target`, `before` and `after` to
`append_lab_op` (`circuit/run_session.py:78`), which does not take them. The
request returns a 500, but the saved answer has already changed and the action is
not logged.

Fix: put the values in `detail`, save the lab metadata before logging (the later
save would erase the log entry), and add a test.

### Agent edits do not appear in an open Control Studio
`ui_server/studio_events.py:29` only reports edits made in its own process. An
agent works in a separate process, so its edit is saved but the open page is not
told. The circuit version, `collab/run_events.py`, already watches the files.

Fix: do the same for studio sessions. Digital Studio's page does not listen for
events yet, so it also needs a UI change.

### Two edits at once can lose one
`studio_kernel/session.py:284` loads a session, changes it and saves it without a
lock. When two threads each added 20 notes, only 20 of the 40 were kept, and there
was no error. Files are now replaced in one step, so a half-written file is no
longer the problem, but the second save can still overwrite the first edit.

Fix: hold a lock that works across processes from load to save. A later step could
refuse an edit based on an old revision.

### Symbols such as Ω, µ and ρ arrive damaged over MCP on Windows
`mcp/server.py:540` reads its input with the Windows default encoding, so `µ`
reaches the tools as `Âµ`. A circuit or question sent by an agent can be changed
before Arc sees it. Reading and writing files is already fixed.

Fix: read MCP input as UTF-8.

## Fix next

### Some slow requests still hold up the whole server
Control simulation and new problems now run in the background. These routes still
do their work directly, so other pages wait for them (by reading):
- circuit simulation (`ui_server/studio_routes.py:280`)
- saving a circuit, which can start a new check (`ui_server/app.py:1046`)
- restoring a lab (`ui_server/app.py:1130`)
- adding a document and searching (`ui_server/app.py:1193` and `:1253`)

Fix: move them to the thread pool in the same way.

### Submitted web evidence is not used
`arc_web_evidence_submit` stores the evidence (`mcp/server.py:483`), but the run
stays `unchecked`. Only a workflow step reads the evidence, and every new
execution starts a new run.

Separately, the checked-in `arc.toml` uses the `offline` provider. With it, a claim
that has no matching fixture stops the whole run (`web_verify/providers.py:39`).

Fix: check the run again when evidence arrives, and treat a missing fixture as
unverified.

### The runner ignores `timeout_s` and `optional`
Workflow steps can set a time limit or be marked optional, but `runner/fsm.py:94`
uses neither. A step with a 1 s limit ran for its full 2.5 s, and an error in an
optional step stopped the whole run. A run that fails this way gets no summary, so
it can appear in the list but cannot be opened.

Fix: honour both settings and save a summary for failed runs. Python cannot stop a
running thread, so a time limit can only stop waiting for the step.

### Core MCP tools report errors in different ways
- `render_visual` and `circuit_studio_image_to_netlist` fail when the run already
  exists, because `create_run_dir` (`runner/runs.py:34`) expects a new folder.
- `run_workflow` with an unknown name returns a protocol error, not a normal tool
  error (`mcp/server.py:423`).
- `circuit_studio_get` creates an empty run when the id is mistyped
  (`circuit/mcp_lab.py:184`).
- Confirming a circuit read from an image always checks a fixed 1k/1k divider,
  whatever the image shows (`circuit/mcp_tools.py:95`, by reading).

Fix: use one error format for all tools, never create a run when only reading, and
check the circuit that was actually read.

### Document search is unstable and hides misses
`rag/hybrid.py:53` uses Python's `hash()`, which gives different values each time
Python starts, so the same search can score differently. This affects installs
without the optional embedding model.

`rag/retrieve.py:158` returns the best few passages even when nothing matches. A
search for "zebra giraffe" returned a passage about something else, although the
docs promise that an empty result is visible.

Fix: use a stable hash and remove the fallback.

## Smaller items

- **Adding a document twice** duplicates its rows in the inventory
  (`rag/inventory.py`). Replace the old rows instead.
- **Adding documents gets slower as the store grows**, because
  `rag/graph_store.py:48` compares each new link with every existing one. A 281 KB
  file took 3.9 s; a 562 KB file added after it took 11.2 s. Use a set.
- **Workflow files are read again on every call** (`catalog.py:53` and `:61`),
  about 0.65 s each time on a busy machine. Extend the cache already in that file.
- **Confirming an invalid circuit reports success**, because the error is ignored
  (`ui_server/app.py:1179`). Return the error and do not mark the run as confirmed.

## Planning the work

These changes touch the same files, so do them one after another:
- `ui_server/app.py`: slow requests, confirming an invalid circuit
- `mcp/server.py`: symbols over MCP, web evidence, tool errors
- `runner/`: time limits and optional steps, tool errors

Good places to start, because each is small and separate:
1. "Accept simulated"
2. Agent edits in Control Studio
3. Document search

## Not covered

- Simulations with ngspice, real MATLAB, and live web search
- PDF and scanned-document import
- An installed package, macOS and Linux
- `collab/workflow.py`, `vertical_pack.py`, `rlvr_env`, the benchmark and eval
  code, and most of `visual_kit`
- Features added after commit `da07fd38`, such as circuit file import and the new
  Signals Studio
- A full comparison of the docs with the code
