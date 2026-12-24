"""Syllabus simulators (moved to ``studio_kernel/simulators/``, one module per kind).

Kept so existing imports work; new code should use ``studio_kernel.simulators``.
"""

from __future__ import annotations

from electrical_engineer.studio_kernel.simulators._figure import _wave  # noqa: F401
from electrical_engineer.studio_kernel.simulators.bridge import bridge  # noqa: F401
from electrical_engineer.studio_kernel.simulators.circuit import circuit_study  # noqa: F401
from electrical_engineer.studio_kernel.simulators.dcdc import _dcdc_traces, dcdc  # noqa: F401
from electrical_engineer.studio_kernel.simulators.digital import digital_timing  # noqa: F401
from electrical_engineer.studio_kernel.simulators.idmt import idmt  # noqa: F401
from electrical_engineer.studio_kernel.simulators.inverter import inverter  # noqa: F401
from electrical_engineer.studio_kernel.simulators.machine import machine_case  # noqa: F401
from electrical_engineer.studio_kernel.simulators.meter import meter  # noqa: F401
from electrical_engineer.studio_kernel.simulators.power import power_study  # noqa: F401
from electrical_engineer.studio_kernel.simulators.rectifier import _rect_vo, rectifier  # noqa: F401
from electrical_engineer.studio_kernel.simulators.signals import signals  # noqa: F401
from electrical_engineer.studio_kernel.simulators.smith import smith_stub  # noqa: F401
