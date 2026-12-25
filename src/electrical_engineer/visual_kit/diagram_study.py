"""Which drawing and which curves belong to each study recipe."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from electrical_engineer.visual_kit import drawings as draw
from electrical_engineer.visual_kit import figures as fig
from electrical_engineer.visual_kit.diagram_validate import SCHEMA, VERSION

Problem = dict[str, Any]
Builder = Callable[[Problem], dict[str, Any] | None]


def diagram(title: str, *panels: dict[str, Any]) -> dict[str, Any] | None:
    """None when there is nothing to show, so the page offers no empty tab."""
    return {"schema": SCHEMA, "version": VERSION, "title": title, "panels": list(panels)} if panels else None


def _study(title: str, drawing: Callable[[Problem], Any] | None = None, curves: Callable[[Problem], list] | None = None) -> Builder:
    def build(problem: Problem) -> dict[str, Any] | None:
        panels = [drawing(problem)] if drawing else []
        return diagram(title, *panels, *(fig.curves_for(curves, problem) if curves else []))

    return build


def _spwm_drawing(p: Problem) -> dict[str, Any]:
    return draw.inverter(p, 2 if str(p.get("phases") or "3") == "1" else 3)


_LEAD, _LAG = "(αTs + 1) / (Ts + 1)", "(Ts + 1) / (βTs + 1)"

STUDY_BUILDERS: dict[str, Builder] = {
    "rectifier-1ph-study": _study("Single-phase rectifier", draw.rectifier_1ph, lambda p: fig.rectifier(p, 1)),
    "rectifier-3ph-study": _study("Three-phase rectifier", draw.rectifier_3ph, lambda p: fig.rectifier(p, 3)),
    "boost-converter-study": _study("Boost converter", draw.boost, lambda p: fig.converter(p, "boost_ccm")),
    "buck-boost-converter-study": _study("Buck-boost converter", draw.buck_boost, lambda p: fig.converter(p, "buck_boost_ccm")),
    "six-step-inverter-study": _study("Six-step inverter", draw.inverter, fig.six_step),
    "spwm-inverter-study": _study("Sine PWM inverter", _spwm_drawing, fig.spwm),
    "idmt-relay-study": _study("Overcurrent relay", draw.idmt, fig.idmt),
    "idmt-coordination-study": _study("Two relays in series", draw.coordination, fig.coordination),
    "differential-protection-study": _study("Differential protection", draw.differential, fig.differential),
    "distance-mho-study": _study("Distance protection", draw.distance, fig.mho),
    "circuit-breaker-rrrv-study": _study("Restriking voltage", None, fig.restriking),
    "critical-clearing-study": _study("One machine and a large grid", draw.machine_to_grid, fig.power_angle),
    "lfc-single-area-study": _study("Frequency control of one area", draw.frequency_control),
    "pid-zn-ultimate-study": _study("PID control loop", draw.pid_loop),
    "pid-zn-reaction-curve-study": _study("PID control loop", draw.pid_loop, fig.reaction_curve),
    "lead-compensator-design-study": _study(
        "Lead compensator", lambda p: draw.compensated_loop(p, "Lead", _LEAD), lambda p: fig.compensated(p, "lead_compensator")
    ),
    "lag-compensator-design-study": _study(
        "Lag compensator", lambda p: draw.compensated_loop(p, "Lag", _LAG), lambda p: fig.compensated(p, "lag_compensator")
    ),
    "second-order-specs-study": _study("Second-order step response", None, fig.second_order),
    "fourier-series-study": _study("Fourier series", None, fig.fourier),
    "convolution-study": _study("Convolution", None, fig.convolution),
    "dft-spectrum-study": _study("Spectrum", None, fig.dft),
    "sampling-aliasing-study": _study("Sampling", None, fig.aliasing),
    "laplace-inverse-study": _study("Inverse Laplace transform", None, fig.laplace),
    "bjt-bias-study": _study("Transistor bias circuit", draw.bjt_bias),
    "opamp-amplifier-study": _study("Op-amp circuit", draw.opamp),
    "bridge-balance-study": _study("Bridge", draw.bridge, fig.bridge),
    "meter-range-extension-study": _study("Meter with a wider range", draw.meter_range),
    "transformer-tests-study": _study("Equivalent circuit from the two tests", draw.transformer),
    "induction-torque-slip-study": _study("Induction motor", None, fig.torque_slip),
    "synchronous-regulation-study": _study("Alternator phasors", None, fig.phasors),
    "thevenin-equivalent-study": _study("Thévenin equivalent", draw.thevenin),
    "max-power-transfer-study": _study("Maximum power transfer", None, fig.max_power),
    "two-port-study": _study("Two-port network", draw.two_port),
    "resonance-study": _study("Resonance", None, fig.resonance),
}
