# Install Arc

You do not need Python or anything else first.

## Windows 10 and 11

1. Download `Arc_<version>_x64-setup.exe` and open it.
2. Windows shows **"Windows protected your PC"**. Choose **More info**, then **Run anyway**.
3. Finish the installer. It does not ask for an administrator. Arc is then in the Start menu.

The warning appears because Arc is not signed with a paid certificate, so Windows does not know who made it. Only run a copy you got from Arc's own download link.

## Mac

1. Open the `.dmg` for your Mac (Apple silicon or Intel) and drag Arc to Applications.
2. Open Arc. macOS refuses the first time.
3. Go to **System Settings > Privacy & Security** and choose **Open Anyway**.

For circuit simulation, also install ngspice: `brew install ngspice`.

## Ubuntu 22.04 or newer

```bash
sudo apt install ./Arc_<version>_amd64.deb
```

This also installs ngspice, which Arc uses for circuit simulation. Keep the `./` in front of the file name.
