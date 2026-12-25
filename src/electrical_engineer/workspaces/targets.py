"""What a PDF passage can be sent to, and how quantities are read out of it.

Nothing here solves from prose. A passage only *suggests* values; the student confirms every one,
and the recipe or studio runs on the confirmed numbers.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Any

_PREFIX = {"G": 1e9, "M": 1e6, "k": 1e3, "K": 1e3, "": 1.0, "m": 1e-3, "u": 1e-6, "µ": 1e-6, "μ": 1e-6, "n": 1e-9, "p": 1e-12}

# unit text -> (dimension, factor, takes SI prefix)
_UNITS: dict[str, tuple[str, float, bool]] = {
    "ohms": ("ohm", 1, True),
    "ohm": ("ohm", 1, True),
    "Ohms": ("ohm", 1, True),
    "Ohm": ("ohm", 1, True),
    "\u03a9": ("ohm", 1, True),
    "\u2126": ("ohm", 1, True),
    "volts": ("V", 1, False),
    "volt": ("V", 1, False),
    "V": ("V", 1, True),
    "amps": ("A", 1, False),
    "A": ("A", 1, True),
    "Mvar": ("Mvar", 1, False),
    "MVAr": ("Mvar", 1, False),
    "MW": ("MW", 1, False),
    "Hz": ("Hz", 1, True),
    "rad/s": ("rad/s", 1, True),
    "N·m": ("N·m", 1, False),
    "N.m": ("N·m", 1, False),
    "N m": ("N·m", 1, False),
    "Nm": ("N·m", 1, False),
    "degrees": ("deg", 1, False),
    "deg": ("deg", 1, False),
    "°": ("deg", 1, False),
    "p.u.": ("pu", 1, False),
    "pu": ("pu", 1, False),
}
_UNIT_ALT = "|".join(re.escape(u) for u in sorted(_UNITS, key=len, reverse=True))
_NUMBER = r"[-+\u2212]?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?(?:[eE][-+]?\d+)?"
_QUANTITY = re.compile(
    rf"(?:(?<![A-Za-z0-9])(?P<sym>[A-Za-zα-ωΑ-Ω][A-Za-z0-9_]*)\s*=\s*)?"
    rf"(?<![\w.])(?P<num>(?=[-+\u2212]?\.?\d){_NUMBER})"
    rf"(?:\s*(?P<pre>[GMkKmuµμnp]?)(?P<unit>{_UNIT_ALT})(?![A-Za-z])|(?P<bare>[kKM])(?![A-Za-z\u03a9\u2126]))?"
)


@dataclass(frozen=True)
class Quantity:
    value: float
    dim: str | None
    symbol: str | None


@dataclass(frozen=True)
class Field:
    key: str
    label: str
    dim: str  # "1" means a plain number
    symbols: tuple[str, ...]
    scale: float = 1.0  # confirmed SI value * scale = what the solver takes (11 kV -> 11)

    def public(self) -> dict[str, Any]:
        unit = {"ohm": "Ω", "1": "", "deg": "°"}.get(self.dim, self.dim)
        return {"key": self.key, "label": self.label, "unit": f"k{unit}" if self.scale == 1e-3 else unit}


@dataclass(frozen=True)
class Target:
    id: str
    title: str
    kind: str  # "recipe" | "studio"
    ref: str  # recipe id, or syllabus simulator kind (also the studio tab)
    fields: tuple[Field, ...]
    result_label: str
    unit: str
    keywords: tuple[str, ...]
    base: dict[str, Any] = field(default_factory=dict)
    result_key: str = ""  # studios only: which readout is the answer

    def public(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "title": self.title,
            "kind": self.kind,
            "fields": [f.public() for f in self.fields],
            "result_label": self.result_label,
            "unit": self.unit,
        }


def _r(key: str, label: str, *symbols: str) -> Field:
    return Field(key, label, "ohm", symbols)


TARGETS: tuple[Target, ...] = (
    Target("ohms-law", "Ohm's law: current", "recipe", "solve-circuit-problem",
           (Field("v", "Voltage V", "V", ("v", "vs", "e")), _r("r", "Resistance R", "r")),
           "Current", "A", ("ohm", "current", "resistor", "resistance"), {"kind": "ohms_law"}),
    Target("voltage-divider", "Voltage divider", "recipe", "solve-circuit-problem",
           (Field("vin", "Input Vin", "V", ("vin", "vs", "v")), _r("r1", "Top R1", "r1"), _r("r2", "Bottom R2", "r2")),
           "Vout across R2", "V", ("divider", "vout", "r1", "r2"), {"kind": "voltage_divider"}),
    Target("max-power", "Maximum power transfer", "recipe", "max-power-transfer-study",
           (Field("vth_rms", "Thevenin Vth (rms)", "V", ("vth",)), _r("rth", "Thevenin Rth", "rth")),
           "Maximum power", "W", ("maximum power", "matched load")),
    Target("opamp-inverting", "Inverting op-amp gain", "recipe", "opamp-amplifier-study",
           (_r("rf", "Feedback Rf", "rf", "r2"), _r("r1", "Input R1", "r1", "rin")),
           "Gain", "V/V", ("op-amp", "opamp", "op amp", "inverting", "feedback resistor"),
           {"config": "inverting", "vin": [1]}),
    Target("wheatstone", "Wheatstone bridge balance", "recipe", "bridge-balance-study",
           (_r("r1", "R1", "r1"), _r("r2", "R2", "r2"), _r("r3", "R3", "r3")),
           "Unknown arm", "Ω", ("wheatstone", "bridge", "balance"), {"bridge": "wheatstone"}),
    Target("second-order", "Second-order overshoot", "recipe", "second-order-specs-study",
           (Field("zeta", "Damping ratio ζ", "1", ("zeta", "ζ")),
            Field("wn", "Natural frequency ωn", "rad/s", ("wn", "ωn", "omega_n"))),
           "Overshoot", "%", ("overshoot", "damping", "natural frequency", "second-order", "second order")),
    Target("rectifier-3ph", "Three-phase full converter", "recipe", "rectifier-3ph-study",
           (Field("v_ll_rms", "Line voltage (rms)", "V", ("vll", "vl", "v")),
            Field("alpha_deg", "Firing angle α", "deg", ("alpha", "α")),
            Field("f_hz", "Supply frequency", "Hz", ("f",))),
           "Average output", "V", ("rectifier", "converter", "firing angle", "three-phase"),
           {"topology": "full", "io_a": 0, "ls_h": 0}),
    Target("dc-motor", "DC motor speed", "recipe", "solve-drives-problem",
           (Field("v_dc", "Armature voltage", "V", ("v", "va", "vdc")), _r("ra_ohm", "Armature Ra", "ra"),
            Field("k_torque", "Machine constant k (V·s/rad)", "1", ("k", "kt", "ke")),
            Field("t_load_nm", "Load torque", "N·m", ("t", "tl"))),
           "Speed", "rpm", ("dc motor", "armature", "speed", "torque"), {"kind": "dc"}),
    Target("idmt", "IDMT relay time (standard inverse)", "recipe", "idmt-relay-study",
           (Field("i_fault_a", "Fault current", "A", ("if", "ifault")),
            Field("ct_primary_a", "CT primary", "A", ()),
            Field("ct_secondary_a", "CT secondary", "A", ()),
            Field("plug_setting", "Plug setting", "1", ("ps", "psm")),
            Field("tms", "Time multiplier TMS", "1", ("tms",))),
           "Operating time", "s", ("relay", "idmt", "tms", "plug setting"), {"curve": "standard"}),
    Target("lg-fault", "Line-to-ground fault current", "recipe", "simulate-power-fault",
           (Field("z1_pu", "Z1", "pu", ("z1", "x1")), Field("z2_pu", "Z2", "pu", ("z2", "x2")),
            Field("z0_pu", "Z0", "pu", ("z0", "x0"))),
           "Fault current", "pu", ("line-to-ground", "ground fault", "sequence", "fault"), {"fault_type": "LG"}),
    Target("studio-thevenin", "Circuit study: Thevenin", "studio", "circuit",
           (Field("vin", "Source Vin", "V", ("vin", "vs", "v")), _r("r1", "R1", "r1"), _r("r2", "R2", "r2")),
           "Vth", "V", ("thevenin", "equivalent"), {"kind": "thevenin"}, "vth_v"),
    Target("studio-smith", "Smith chart", "studio", "smith",
           (_r("zl_re", "Load real part", "rl"), _r("zl_im", "Load imaginary part", "xl"),
            _r("z0", "Line impedance Z0", "z0", "zo")),
           "VSWR", "", ("smith", "vswr", "reflection", "transmission line"), {}, "vswr"),
)
BY_ID = {t.id: t for t in TARGETS}


def quantities(text: str) -> list[Quantity]:
    """Every number in ``text`` with a unit, or named like ``R1 = 100``."""
    out: list[Quantity] = []
    for m in _QUANTITY.finditer(text or ""):
        sym, unit, bare = m["sym"], m["unit"], m["bare"]
        if not (sym or unit or bare):
            continue
        value = float(m["num"].replace(",", "").replace("\u2212", "-"))
        dim: str | None = None
        if bare:
            value, dim = value * _PREFIX[bare], "ohm"  # "10k" on a circuit is a resistor
        elif unit:
            dim, factor, prefixed = _UNITS[unit]
            if m["pre"] and not prefixed:
                continue
            value *= factor * _PREFIX[m["pre"] or ""]
        out.append(Quantity(value, dim, sym.lower().replace("_", "") if sym else None))
    return out


def suggest_values(target: Target, text: str) -> dict[str, float]:
    """Values read from the passage. A field stays out when the passage is silent or ambiguous."""
    found = quantities(text)
    out: dict[str, float] = {}

    def fits(q: Quantity, f: Field) -> bool:
        return q.dim == f.dim or q.dim is None or (f.dim in ("1", "pu") and q.dim in (None, "pu"))

    def put(f: Field, options: list[Quantity]) -> None:
        if len({q.value for q in options}) == 1:
            out[f.key] = options[0].value * f.scale

    for f in target.fields:
        names = {s.lower().replace("_", "") for s in f.symbols}
        put(f, [q for q in found if q.symbol in names and fits(q, f)])
    for f in target.fields:
        same = [g for g in target.fields if g.dim == f.dim]
        loose = [q for q in found if q.symbol is None and q.dim == f.dim]
        # Two resistors and two blanks could go either way round, so only a one-to-one match is filled.
        if f.key not in out and len(same) == 1:
            put(f, loose)
    return out


def suggest(text: str) -> dict[str, Any]:
    """Best-matching target (or None) and the values each target would start from."""
    low = (text or "").lower()
    ranked = sorted(TARGETS, key=lambda t: -sum(k in low for k in t.keywords))
    best = ranked[0] if ranked and any(k in low for k in ranked[0].keywords) else None
    return {
        "target": best.id if best else None,
        "values": {t.id: suggest_values(t, text) for t in TARGETS},
    }


def read_values(target: Target, raw: dict[str, Any]) -> dict[str, float]:
    """The student's confirmed values as numbers in the solver's units. Raises ValueError."""
    out: dict[str, float] = {}
    for f in target.fields:
        text = str(raw.get(f.key, "")).strip()
        if not text:
            raise ValueError(f"{f.label} is empty.")
        try:
            value = float(text.replace(",", ""))
        except ValueError:
            m = _QUANTITY.fullmatch(text)
            q = quantities(text)
            if m is None or len(q) != 1 or q[0].dim != f.dim:
                raise ValueError(f"{f.label}: {text!r} is not a value in {f.public()['unit'] or 'plain numbers'}.") from None
            value = q[0].value * f.scale
        if not math.isfinite(value):
            raise ValueError(f"{f.label} must be a finite number.")
        out[f.key] = value
    return out
