from electrical_engineer.visual_kit.diagram_validate import SCHEMA, validate_diagram


def test_ok_schematic() -> None:
    errs = validate_diagram(
        {
            "schema": SCHEMA,
            "panels": [
                {
                    "kind": "schematic",
                    "components": [{"id": "r1", "type": "resistor", "at": [0, 0], "rot": 0}],
                }
            ],
        }
    )
    assert errs == []


def test_bad_schema() -> None:
    assert validate_diagram({"schema": "x", "panels": []})


def test_wire_needs_a_terminal_that_exists() -> None:
    panel = {
        "kind": "schematic",
        "components": [{"id": "d1", "type": "diode", "at": [0, 0]}, {"id": "r", "type": "resistor", "at": [4, 0]}],
        "wires": [{"from": "d1.b", "to": "r.a"}],
    }
    assert validate_diagram({"schema": SCHEMA, "panels": [panel]}) == ["panels[0]: no terminal d1.b"]
