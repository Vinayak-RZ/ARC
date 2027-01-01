"""Windows gives a path in its long form while the file is being swapped; that must not read as another place."""

from pathlib import Path

import pytest

from electrical_engineer.runner.runs import UnsafePathError, safe_join, stay_inside

LONG = "\\\\?\\"


def _resolves_to(monkeypatch, name: str, target: str) -> None:
    plain = Path.resolve
    monkeypatch.setattr(Path, "resolve", lambda self, strict=False: Path(target) if self.name == name else plain(self, strict))


def test_the_long_form_of_a_file_inside_is_accepted(tmp_path, monkeypatch) -> None:
    _resolves_to(monkeypatch, "a.json", f"{LONG}{tmp_path.resolve() / 'a.json'}")
    assert safe_join(tmp_path, "a.json") == tmp_path / "a.json"
    assert stay_inside(tmp_path, tmp_path / "a.json") == tmp_path / "a.json"


@pytest.mark.parametrize("prefix", ["", LONG])
def test_a_link_that_leads_out_is_refused_in_either_form(tmp_path, monkeypatch, prefix) -> None:
    inside = tmp_path / "in"
    inside.mkdir()
    _resolves_to(monkeypatch, "a.json", f"{prefix}{tmp_path.resolve() / 'out' / 'a.json'}")
    with pytest.raises(UnsafePathError):
        safe_join(inside, "a.json")
    with pytest.raises(UnsafePathError):
        stay_inside(inside, inside / "a.json")
