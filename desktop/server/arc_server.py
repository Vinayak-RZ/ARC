"""The `electrical-engineer` program, as the frozen executable inside the desktop installer."""

import multiprocessing

from electrical_engineer.cli import main

if __name__ == "__main__":
    multiprocessing.freeze_support()
    raise SystemExit(main())
