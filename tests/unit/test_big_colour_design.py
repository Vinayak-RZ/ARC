"""The Big colour design files stay readable, connected and in step with each other."""

from __future__ import annotations

import re
from pathlib import Path

import pytest

DESIGN = Path(__file__).resolve().parents[2] / "docs" / "design"
BIG = Path(__file__).resolve().parents[2] / "design-system"
DOCS = [
    DESIGN / "README.md",
    *sorted(BIG.glob("*.md")),
    BIG / "references" / "README.md",
    DESIGN / "live-wire" / "README.md",
    DESIGN / "lab-bench" / "README.md",
]
PALETTE = {
    name: colours
    for name, *colours in re.findall(
        r'\[data-subject="(\w+)"\]\s*\{ --bg: (#\w{6}); --on: (#\w{6}); --hi: (#\w{6}); --block: (#\w{6}); \}',
        (BIG / "bc.css").read_text(encoding="utf-8"),
    )
}


def _luminance(colour: str) -> float:
    parts = [int(colour[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [p / 12.92 if p <= 0.04045 else ((p + 0.055) / 1.055) ** 2.4 for p in parts]
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]


def _contrast(a: str, b: str) -> float:
    low, high = sorted((_luminance(a), _luminance(b)))
    return (high + 0.05) / (low + 0.05)


def test_every_subject_has_colours() -> None:
    assert len(PALETTE) == 11


@pytest.mark.parametrize("subject", sorted(PALETTE))
def test_subject_colours_can_be_read(subject: str) -> None:
    stage, text, accent, panel = PALETTE[subject]
    assert _contrast(stage, text) >= 4.5
    assert _contrast(panel, text) >= 4.5
    assert _contrast(stage, accent) >= 3  # lines and large numbers only


@pytest.mark.parametrize("subject", sorted(PALETTE))
def test_guide_table_matches_the_stylesheet(subject: str) -> None:
    stage, text, accent, _ = PALETTE[subject]
    guide = (BIG / "README.md").read_text(encoding="utf-8")
    row = f"| `{subject}` | `{stage}` | `{text}` | {_contrast(stage, text):.1f} | `{accent}` | {_contrast(stage, accent):.1f} |"
    assert row in guide


@pytest.mark.parametrize("doc", DOCS, ids=lambda p: str(p.relative_to(DESIGN.parents[1])))
def test_links_lead_somewhere(doc: Path) -> None:
    links = re.findall(r"\]\(([^)\s]+)\)", doc.read_text(encoding="utf-8"))
    missing = [
        u for u in links if not u.startswith("http") and not (doc.parent / u.split("#")[0]).exists()
    ]
    assert not missing
