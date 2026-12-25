# Arc desktop

A Tauri window around the same local server as `electrical-engineer ui`. It adds **Workspaces**: open one of your own folders, read its PDFs, and send a passage or region to a recipe or studio.

## Run it

You need [Rust](https://rustup.rs) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system. On Windows that is the C++ Build Tools.

```bash
pip install -e .                       # from the repository root
cd ui && npm ci && npm run build && cd ..
cargo run --manifest-path desktop/src-tauri/Cargo.toml
```

There is no installer yet. The app starts the `electrical-engineer` it finds on `PATH`.

| Variable | Use |
|---|---|
| `ARC_SERVER` | Path to another `electrical-engineer`, for example one in a virtual environment |
| `ARC_HOME` | Where Arc keeps its own `runs/`. Default: the app's data folder |

## What it writes in your folder

| Path | Content |
|---|---|
| `lecture3.pdf.arc.json` | What you sent from `lecture3.pdf`, the values you confirmed, and each result |
| `Arc/runs/<id>/result.md` | The same result as readable text, next to the run's own files |

Your PDF is only read, never written. The list of recent folders is kept in `~/.local/share/electrical-engineer/workspaces.json`.

## Test

`ui/e2e/workspaces.spec.ts` drives the real server and a real folder. Only the native picker is replaced.

```bash
cd ui && npx playwright test -c e2e/playwright.config.ts workspaces.spec.ts
```

On Windows, `desktop/e2e.ps1` drives the real window and the real folder picker: open, select, solve, crash, restart. Use a fresh folder with a `lecture3.pdf` (its header says what the PDF must contain).
