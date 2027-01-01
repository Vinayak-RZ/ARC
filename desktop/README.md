# Arc desktop

A Tauri window around the same local server as `electrical-engineer ui`. It adds **Workspaces**: open one of your own folders, read its PDFs, and send a passage or region to a recipe or studio.

## Installers

Steps for students, including the Windows warning, are in [INSTALL.md](INSTALL.md).

The `desktop` workflow (`.github/workflows/desktop.yml`) builds one for Windows, macOS (Apple silicon and Intel) and Linux, and keeps them as files on the run. A push publishes nothing. To release, run the workflow by hand with a version (the one in `src-tauri/tauri.conf.json`): it makes a **draft** GitHub release with the installers, `SHA256SUMS.txt` and [RELEASE_NOTES.md](RELEASE_NOTES.md), for a person to publish.

`server/build.py` writes `THIRD_PARTY_LICENSES.txt` for the Python, JavaScript and Rust code that is shipped. A student needs no Python, Node or Rust: the installer carries the server, frozen with PyInstaller.

| System | File | ngspice |
|---|---|---|
| Windows 10 and 11 | `Arc_<version>_x64-setup.exe`, installs for one user without an administrator | Included |
| macOS | `.dmg` | Uses an installed one (`brew install ngspice`) |
| Ubuntu 22.04 or newer | `.deb` | Installed by the package manager, as a dependency |

The installers are not signed with a paid certificate. Windows shows "Windows protected your PC" (choose **More info**, then **Run anyway**). macOS refuses the first start until it is allowed under **System Settings > Privacy & Security**.

To build one yourself, on the system it is for:

```bash
cd ui && npm ci && npm run build && cd ..
python -m venv .venv-desktop && . .venv-desktop/bin/activate   # a fresh one
python desktop/server/build.py                                  # the server (needs Rust, for the licences)
python desktop/server/smoke.py desktop/server-dist/arc-server/arc-server
mkdir -p desktop/ngspice-dist && touch desktop/ngspice-dist/README.txt
cargo install tauri-cli --version "^2" --locked
cd desktop/src-tauri && cargo tauri build --config tauri.bundle.conf.json
```

## Run from a checkout

You need [Rust](https://rustup.rs) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system. On Windows that is the C++ Build Tools.

```bash
pip install -e .                       # from the repository root
cd ui && npm ci && npm run build && cd ..
cargo run --manifest-path desktop/src-tauri/Cargo.toml
```

Without a bundled server the app starts the `electrical-engineer` it finds on `PATH`.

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
