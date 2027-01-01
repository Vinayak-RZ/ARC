"""Every reason the revision map's feedback form can send is one the server accepts."""

import re
from pathlib import Path

from electrical_engineer.learn.revision import REASONS

PANEL = Path(__file__).resolve().parents[2] / "ui" / "src" / "revision" / "RevisionPanel.jsx"


def test_form_reasons_are_accepted() -> None:
    source = PANEL.read_text(encoding="utf-8")
    lists = re.findall(r"const (?:EDGE|CONCEPT)_REASONS = \[(.*?)\n\];", source, re.DOTALL)
    sent = {code for body in lists for code in re.findall(r'\["(\w+)",', body)}
    sent |= set(re.findall(r'reason: "(\w+)"', source))
    assert len(lists) == 2
    assert sent <= REASONS, sorted(sent - REASONS)
