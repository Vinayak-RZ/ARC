"""Human titles for saved runs. Recipe + kind + find."""

from __future__ import annotations

from typing import Any

from electrical_engineer.circuit.answer_label import format_answer
from electrical_engineer.engines.solvers.forms import FORMS

FORM_TITLES = {f["recipe"]: f["title"] for f in FORMS.values()}  # one name for a kind of problem, everywhere

KIND_HEAD = {
    "voltage_divider": "Voltage divider",
    "ohms_law": "Ohm's law",
    "series_rlc": "Series RLC",
    "dc": "DC drive",
}

KIND_FIND = {
    "voltage_divider": "Vout",
    "ohms_law": "I",
    "series_rlc": "Vc,peak",
    "dc": "rpm",
}

RECIPE_HEAD = {
    "solve-circuit-problem": "Circuit problem",
    "simulate-circuit": "Circuit simulation",
    "simulate-after-confirm": "Confirmed simulation",
    "solve-control-problem": "Control step",
    "smib-swing-study": "Generator swing after a fault",
    "solve-drives-problem": "Drive speed",
    "solve-digital-control-problem": "Digital loop",
    "solve-signals-problem": "Signals problem",
    "unmatched-cosolver": "Open question",
    "explain-circuits": "Circuits explanation",
    "explain-control": "Control explanation",
    "explain-signals": "Signals explanation",
    "explain-power": "Power explanation",
    "photo-to-netlist": "Photo to netlist",
}


RECIPE_QUANTITY = {
    "rectifier-3ph-study": "Vo",
    "rectifier-1ph-study": "Vo",
    "idmt-relay-study": "Relay time t",
}


def _unit_for_label(label: str) -> str:
    lower = str(label or "").strip().lower()
    if lower in {"vo", "vout", "vc,peak", "vc"} or lower.startswith("vo,"):
        return "V"
    if "relay time" in lower or (lower.startswith("t") and "time" in lower):
        return "s"
    if lower == "i":
        return "A"
    if lower == "rpm" or "rpm" in lower:
        return "rpm"
    if "db" in lower:
        return "dB"
    return ""


def quantity_label(recipe_id: str, problem: dict[str, Any] | None) -> str:
    problem = problem or {}
    if recipe_id in RECIPE_QUANTITY:
        return RECIPE_QUANTITY[recipe_id]
    kind = str(problem.get("kind") or "")
    find = str(problem.get("find") or KIND_FIND.get(kind) or "")
    if find:
        return find
    if recipe_id == "solve-control-problem":
        return "y(∞)"
    head = run_title(recipe_id, problem)
    if "·" in head:
        return head.rsplit("·", 1)[-1].strip()
    return "Answer"


def run_headline(
    recipe_id: str,
    problem: dict[str, Any] | None,
    value: Any,
    unchecked: bool,
    quantity: str | None = None,
    unit: str | None = None,
) -> str | None:
    """``quantity`` and ``unit`` are the ones saved with the run. Older runs have none."""
    if unchecked or value is None or value == "unchecked":
        return None
    label = quantity or quantity_label(recipe_id, problem)
    unit = unit if quantity else _unit_for_label(label)
    digits = 3 if "control" in recipe_id or "signal" in recipe_id else 2
    return f"{label} = {format_answer(value, unit or '', digits)}"


_SPELLED = {
    "agc": "AGC", "bjt": "BJT", "dft": "DFT", "ed": "Economic dispatch", "em": "electromagnetics", "idmt": "IDMT",
    "kmap": "K-map", "lfc": "Load frequency control", "opamp": "Op-amp", "pid": "PID", "rrrv": "RRRV", "spwm": "SPWM",
    "zn": "Ziegler-Nichols", "1ph": "single-phase", "3ph": "three-phase", "mho": "mho", "v2": "", "ee": "EE",
    "fourier": "Fourier", "laplace": "Laplace", "routh": "Routh", "hurwitz": "Hurwitz", "thevenin": "Thevenin",
}  # fmt: skip


def _words(recipe_id: str) -> str:
    """``agc-two-area-study`` -> ``AGC two area``."""
    parts = recipe_id.split("-")
    if len(parts) > 1 and parts[-1] == "study":
        parts = parts[:-1]
    text = " ".join(w for w in (_SPELLED.get(p, p) for p in parts) if w)
    return text[:1].upper() + text[1:]


def run_title(recipe_id: str, problem: dict[str, Any] | None = None) -> str:
    problem = problem or {}
    prompt = str(problem.get("prompt") or "").strip()
    if prompt:
        one = " ".join(prompt.split())
        if len(one) > 56:
            return one[:53] + "…"
        return one
    kind = str(problem.get("kind") or "")
    if kind == "series_rlc" or recipe_id in ("simulate-circuit", "series-rlc-transient"):
        prompt = str(problem.get("prompt") or "").strip()
        if prompt:
            return prompt
        return "Series RLC step"
    head = KIND_HEAD.get(kind) or RECIPE_HEAD.get(recipe_id) or FORM_TITLES.get(recipe_id) or _words(recipe_id)
    find = str(problem.get("find") or KIND_FIND.get(kind) or "")
    if find:
        return f"{head} · {find}"
    return head


def title_with_value(
    recipe_id: str,
    problem: dict[str, Any] | None,
    value: Any,
    unchecked: bool,
    quantity: str | None = None,
    unit: str | None = None,
) -> str:
    headline = run_headline(recipe_id, problem, value, unchecked, quantity, unit)
    if headline:
        return headline
    return run_title(recipe_id, problem)
