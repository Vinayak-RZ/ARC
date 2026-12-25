"""Test defaults for the Arc suite."""

import functools
import os

from fastapi.testclient import TestClient

# UI sample seeding must not fire during TestClient create_app calls.
os.environ.setdefault("EE_NO_SEED", "1")

# The app refuses Host headers that are not loopback, and TestClient's own default is "testserver".
TestClient.__init__ = functools.partialmethod(TestClient.__init__, base_url="http://127.0.0.1:8765")
