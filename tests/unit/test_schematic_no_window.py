"""Saving a schematic must never open a plot window: on a desktop that blocks until it is closed."""

import pytest


def test_schematic_export_never_shows_a_window(tmp_path, monkeypatch) -> None:
    pytest.importorskip("schemdraw")
    import matplotlib.pyplot as plt

    from electrical_engineer.visual_kit.render_circuit import render_schematic_divider

    shown = []
    monkeypatch.setattr(plt, "show", lambda *a, **k: shown.append(1))
    render_schematic_divider(tmp_path)
    assert (tmp_path / "schematic.divider.png").stat().st_size > 0
    assert not shown
