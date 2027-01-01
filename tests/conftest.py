"""Test defaults for the Arc suite."""

import functools
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# UI sample seeding must not fire during TestClient create_app calls.
os.environ.setdefault("EE_NO_SEED", "1")

# The app refuses Host headers that are not loopback, and TestClient's own default is "testserver".
TestClient.__init__ = functools.partialmethod(TestClient.__init__, base_url="http://127.0.0.1:8765")


@pytest.fixture
def folder_links(monkeypatch):
    """For the web version, which links folders. Windows allows that only with a special right."""
    make = Path.symlink_to

    def link(self, *args, **kwargs):
        try:
            make(self, *args, **kwargs)
        except OSError as error:
            if getattr(error, "winerror", None) != 1314:
                raise
            pytest.skip("Windows does not allow folder links here; CI runs this on Linux")

    monkeypatch.setattr(Path, "symlink_to", link)
