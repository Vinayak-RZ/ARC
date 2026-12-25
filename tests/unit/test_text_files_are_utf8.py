"""Windows reads and writes text in a local code page unless told otherwise, which breaks µ, Ω and Hindi."""

from __future__ import annotations

import ast
from pathlib import Path

SRC = Path(__file__).resolve().parents[2] / "src/electrical_engineer"


def test_every_text_file_names_its_encoding() -> None:
    missing = []
    for path in SRC.rglob("*.py"):
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if not isinstance(node, ast.Call) or not isinstance(node.func, ast.Attribute):
                continue
            positional = {"read_text": 0, "write_text": 1}.get(node.func.attr)
            if positional is not None and len(node.args) == positional and not any(k.arg == "encoding" for k in node.keywords):
                missing.append(f"{path.relative_to(SRC).as_posix()}:{node.lineno}")
    assert missing == []
