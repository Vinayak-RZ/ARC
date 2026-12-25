# Digital timing (#84) and Workspaces (#88): status and plan

Status on 25 December 2026.

- **Done**: on `main`.
- **Built, waiting to merge**: in an open pull request.
- **Left**: not started.

Sizes: S is small, M is medium, L is large.

---

## Part 1. Digital timing (#84)

**Status: done on `main`** (#91 and #92). One small clean-up is left.

### Done

| Item | Pull request |
|---|---|
| Type a delay for each gate; the critical path lights up | #91 |
| Hazard hunter: see the glitch, add the consensus term, the glitch goes | #91 |
| Build gates from a K-map result | #91 |
| Old Gate timing card removed; old links open Digital Studio | #91 |
| Setup and hold: drag D or the clock edge, and Q goes X in the window | #92 |
| Clock skew can fail hold, and a slower clock does not fix it | #92 |
| Ripple and synchronous counters side by side, in slow motion | #92 |
| State machine slack: raise the clock until a path fails | #92 |

All three "Done when" points in the issue are met. Unit and browser tests
cover them.

### Left

1. **Replace the old gate-chain simulator (S).** Agents can still call it
   with `syllabus_simulate(studio="digital")`. It draws a delayed pulse
   whatever the gates are, so a NOT gate does not invert. Send the call to
   Digital Studio's timing engine, or remove it.
   *Test: a NOT gate inverts, and the path delay matches the studio.*
2. **Optional (S): mark the failing path on the state diagram.** Today the
   slack bar and the equation turn red, but the diagram does not change.

### Decision

- **Close #84 now?** Recommended: yes. Track item 1 as its own bug.

---

## Part 2. Workspaces (#88)

**Status: built, waiting to merge** (#105). On `main` the page is still empty.

A workspace is one of the student's own folders. The student opens a PDF in
it, selects a passage, and sends it to an Arc recipe or studio. The result is
saved beside the PDF. The PDF is never changed.

### Built in #105

| Item | Note |
|---|---|
| Desktop window (Tauri) | Starts Arc's local server and stops it on exit |
| Pick, reopen and remember folders | Uses the system folder picker |
| List PDFs, notes and Arc results | Finds outside changes in about 2 seconds |
| PDF reader | Pages, zoom, text selection and region selection |
| Send a selection | 10 recipes and 2 studios; the student confirms each value |
| Results file | `lecture3.pdf.arc.json`, beside the PDF |
| Runs | Saved in `Arc/runs/`, with a readable `result.md` |
| Web version | Has no Workspaces entry |

#105 also simplifies the Library's "Your documents" page.

### Folder safety rules

Keep these rules in every later change:

- Only a folder the student picked can be opened. A whole drive or the home
  folder is refused.
- Requests name a workspace and a path inside it. A path that leads outside
  the folder is refused.
- Every workspace request needs a random token made at each launch.
- Arc never writes to the PDF. It writes only the results file and the `Arc/`
  folder.
- A damaged results file is reported, never overwritten.
- The student confirms the right to use a file before anything is sent.

### Before merging #105

- Run the full test suites again on the latest `main`.
- Review the folder rules, the token and the server start and stop closely.
- Try the dark theme by eye. The automatic accessibility scan covers light
  only.

### Left after #105, in order

1. **Build the desktop app in CI (S to M).** Nothing builds or tests it
   automatically yet. Start with a Windows build.
2. **Save later studio work in the folder (M).** A studio run sent from a PDF
   is saved there. Work done after opening the full studio still goes to
   Arc's own `runs/`.
   *Test: change a value in the studio, reopen the folder, find the change.*
3. **Installer (L).** Today the student must install Arc's command first. An
   installer should include the server and be signed, so that Windows does not
   warn about it.
4. **macOS and Linux (M).** Only Windows has been tested.
5. **Agent access to a folder (M).** Off by default, and allowed by the
   student one folder at a time.
   *Test: an agent is refused until the student allows that folder.*

### Risks

- Cloud-synced folders can hold files that are not downloaded yet.
- A PDF open in another program may be locked.
- Checking every 2 seconds may be slow in a very large folder.

### Decisions

| Question | Recommendation |
|---|---|
| Close #88 when #105 merges? | Yes. Move the items above to their own issues. |
| Is a 2-second check enough? | Yes for now. Use a file watcher if large folders are slow. |
| Read text from scanned pages? | Not now. The student types the values. |
| Ship an installer now? | After CI builds the app and the first students have tried it. |

### Not planned here

PDF editing, cloud sync, accounts, a general file manager, templates, version
history, and links from highlights to the revision map.
