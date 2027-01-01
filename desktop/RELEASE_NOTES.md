Arc is a local workspace for undergraduate electrical engineering: lessons you learn by dragging, practice questions, problems solved with your own numbers, and studios for circuits, control, signals, digital logic and machines. It runs on your own computer. You do not need Python.

This is an early release.

## Which file to download

| Your computer | File (the version number is in the name) |
|---|---|
| Windows 10 or 11 | `Arc_..._x64-setup.exe` |
| Mac with an Apple chip (M1 or newer) | `Arc_..._aarch64.dmg` |
| Mac with an Intel processor | `Arc_..._x64.dmg` |
| Ubuntu 22.04 or newer | `Arc_..._amd64.deb` |

Steps for each system: [INSTALL.md](https://github.com/Vinayak-RZ/ARC/blob/main/desktop/INSTALL.md).

On a Mac, also install ngspice for circuit simulation: `brew install ngspice`. The Windows file includes it, and Ubuntu installs it along with Arc.

## The warning on first start

Arc is not signed with a paid certificate, so your computer does not know who made it. Only run a copy you downloaded from this page.

- **Windows** shows "Windows protected your PC". Choose **More info**, then **Run anyway**.
- **Mac** refuses the first start. Open **System Settings > Privacy & Security** and choose **Open Anyway**.

`SHA256SUMS.txt` lets you check that a download is complete and unchanged.

## Updating

Download the new installer and run it. Your work is kept: it is stored apart from the program.

On Windows the installer may first offer to uninstall the old version. That is fine, but **leave "Delete the application data" unticked**. Ticking it deletes your saved work.

On a Mac, drag the new Arc to Applications and replace the old one. On Ubuntu, `sudo apt install ./Arc_..._amd64.deb` again.

## What does not work yet

- You cannot attach a file to a problem.
- There is no assistant inside Arc, and no sign of whether an outside one is connected.
- Home has no box for typing a problem in words.
- Photo to netlist is a stub: you confirm the circuit, and nothing is simulated.
- Book search works for text and Markdown, not for the page layout of scans.
- In the small studios (DC to DC, rectifiers, inverters, power line, Smith chart, bridges, circuit studies, meters), numbers come from the usual formulas and are not checked a second way.
- "Verified" on a saved problem means Arc ran the same solver again. It does not catch a wrong formula.
- Lessons use simple models. Each says what it left out under "Show the maths".

The full list: [State of Arc](https://github.com/Vinayak-RZ/ARC/blob/main/docs/STATE_OF_ARC.md).

## Report a problem

Open an issue at <https://github.com/Vinayak-RZ/ARC/issues>. Say which system you use, what you did, and what you saw.
