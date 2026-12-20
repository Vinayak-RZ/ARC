"""Forward-path blocks share one port rail (horizontal wires)."""

from __future__ import annotations

from itertools import pairwise

import pytest

from electrical_engineer.control_studio.goldens import GOLDENS, pid_dc_motor
from electrical_engineer.control_studio.layout import BLOCK_H, PID_W, layout_chain


def _port_center_y(block: dict) -> float:
    return float(block["y"]) + BLOCK_H / 2


def test_forward_wires_share_port_center_y() -> None:
    diagram = layout_chain(pid_dc_motor())
    by_id = {b["id"]: b for b in diagram["blocks"]}
    centers = [_port_center_y(b) for b in diagram["blocks"] if b["type"] not in ("scope",)]
    assert centers, "expected blocks on diagram"
    rail = centers[0]
    for y in centers:
        assert abs(y - rail) < 1e-6, f"port rail mismatch: {y} vs {rail}"

    for wire in diagram.get("wires") or []:
        to = wire["to"]
        fr = wire["from"]
        if to.endswith(":feedback") or fr.endswith(":tap"):
            continue
        src_id = fr.split(":", 1)[0]
        tgt_id = to.split(":", 1)[0]
        sy = _port_center_y(by_id[src_id])
        ty = _port_center_y(by_id[tgt_id])
        assert abs(sy - ty) < 1e-6, f"forward wire {wire['id']} source y {sy} != target y {ty}"


def test_pid_to_motor_horizontal_gap() -> None:
    diagram = layout_chain(pid_dc_motor())
    by_id = {b["id"]: b for b in diagram["blocks"]}
    pid = by_id["pid1"]
    motor = by_id["motor"]
    gap = float(motor["x"]) - float(pid["x"]) - PID_W
    assert gap >= 40, f"PID→motor gap {gap} px < 40"


@pytest.mark.parametrize("name", ["p_second_order", "pi_dc_motor", "lag_compensator", "type1_integrator", "delay_pade"])
def test_new_goldens_share_rail_with_gaps(name: str) -> None:
    diagram = layout_chain(GOLDENS[name]())
    blocks = sorted(diagram["blocks"], key=lambda b: b["x"])
    assert len({round(_port_center_y(b), 6) for b in blocks}) == 1
    by_id = {b["id"]: b for b in blocks}
    for wire in diagram["wires"]:
        if wire["to"].endswith(":feedback"):
            continue
        src, dst = by_id[wire["from"].split(":")[0]], by_id[wire["to"].split(":")[0]]
        assert dst["x"] > src["x"]
    for a, b in pairwise(blocks):
        assert b["x"] - a["x"] >= 72 + 40 - 1e-6 or a["type"] == "sum"
