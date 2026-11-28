"""Palette definitions for Digital Studio UI."""

from __future__ import annotations

PALETTE = [
    {"id": "state", "label": "State", "kind": "state"},
    {"id": "transition", "label": "Transition", "kind": "tool"},
]

PALETTE_GROUPS = [
    {"id": "fsm", "label": "FSM", "items": ["state", "transition"]},
]
