"""Random state machines: build the circuit from the printed equations, clock it, and compare with the machine."""

from __future__ import annotations

import random

import pytest

from electrical_engineer.digital_studio.design import design_fsm
from electrical_engineer.digital_studio.simulate import simulate_sequence


def _machine(rng: random.Random, kind: str, states: int, inputs: int, width: int) -> dict:
    ids = [f"S{i}" for i in range(states)]

    def out() -> str:
        return format(rng.randrange(2**width), f"0{width}b")

    return {
        "schema": "arc.digital_studio.v1",
        "meta": {"title": "random", "machine_type": kind},
        "inputs": ["x", "y"][:inputs],
        "outputs": ["z"] if width == 1 else [f"z{width - 1 - i}" for i in range(width)],
        "fsm": {
            "states": [{"id": s, "label": s, "initial": i == 0, **({"output": out()} if kind == "moore" else {})} for i, s in enumerate(ids)],
            "transitions": [
                {"id": f"t{i}_{c}", "from": s, "to": rng.choice(ids), "input": format(c, f"0{inputs}b"), **({"output": out()} if kind == "mealy" else {})}
                for i, s in enumerate(ids)
                for c in range(2**inputs)
            ],
        },
    }


def _value(sop: str, values: dict[str, int]) -> int:
    """Read a printed equation such as "Q1·x' + Q0" as a person would."""
    if sop in ("0", "1"):
        return int(sop)
    return int(any(all(values[lit.rstrip("'")] != lit.endswith("'") for lit in term.split("·")) for term in sop.split(" + ")))


@pytest.mark.parametrize("encoding", ["binary", "gray", "one_hot"])
@pytest.mark.parametrize("kind", ["moore", "mealy"])
def test_the_printed_equations_behave_like_the_machine(kind: str, encoding: str) -> None:
    rng = random.Random(f"{kind}{encoding}")
    for _ in range(20):
        inputs, width = rng.randint(1, 2), rng.randint(1, 2)
        machine = _machine(rng, kind, rng.randint(2, 4 if encoding == "one_hot" else 8), inputs, width)
        design = design_fsm(machine, encoding)
        equations = {e["target"]: e["sop"] for e in design["equations"]}
        assert equations, design["checks"]
        word = [format(rng.randrange(2**inputs), f"0{inputs}b") for _ in range(20)]  # the simulator takes 64 characters
        truth = simulate_sequence(machine, ("" if inputs == 1 else " ").join(word))
        assert truth["ok"], truth["errors"]
        bits = design["encoding"]["bits"]
        now = dict(zip(bits, map(int, design["encoding"]["codes"]["S0"]), strict=True))
        for token, step in zip(word, truth["trace"], strict=True):
            seen = {**now, **dict(zip(machine["inputs"], map(int, token), strict=True))}
            after = {q: _value(equations["D" + q[1:]], seen) for q in bits}
            read = seen if kind == "mealy" else after  # a Moore output belongs to the state just entered
            assert "".join(str(_value(equations[z], read)) for z in machine["outputs"]) == step["output"]
            now = after
            assert "".join(str(now[q]) for q in bits) == design["encoding"]["codes"][step["next"]]
