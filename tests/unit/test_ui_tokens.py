from pathlib import Path


def test_css_vars_match_design() -> None:
    css = Path("ui/src/tokens.css").read_text(encoding="utf-8")
    assert "--ee-color-canvas: #f4f6f8" in css
    assert "--ee-color-ink: #1b2430" in css
    assert "--ee-color-primary: #285fc5" in css
    assert "--ee-color-surface-strong: #e1e7ee" in css
    assert "--ee-color-surface-dark: #202020" in css
    assert "--ee-color-primary-disabled: #bccbe2" in css
    assert "--ee-semantic-up: #1a6b45" in css
    assert "--ee-semantic-down: #d0312d" in css
    assert "Geist" in css
    assert "JetBrains Mono" in css
    assert "--ee-border-input: #778597" in css
    assert "--ee-border-input-hover: #59697c" in css
    assert "--ee-color-hairline" in css
    assert ".status-badge" in css
    assert "var(--ee-color-surface-strong)" in css
    assert "outline: none" not in css
    assert ".asset-row:focus-visible" in css
    assert "outline: 2px solid var(--ee-color-primary)" in css
    assert css.count("#285fc5") <= 3  # token definitions only
