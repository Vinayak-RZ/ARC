from electrical_engineer.catalog import load_recipe_meta
from electrical_engineer.visual_kit.diagram_spec import diagram_for_run, saved_diagram
from electrical_engineer.visual_kit.diagram_study import STUDY_BUILDERS
from electrical_engineer.visual_kit.diagram_validate import validate_diagram

_NONE_RECIPES = frozenset(
    {
        "routh-hurwitz-study",
        "kmap-minimization-study",
        "line-parameters-study",
        "capacitance-geometry-study",
    }
)


def test_builders_validate() -> None:
    out = diagram_for_run(None, "solve-circuit-problem", {"kind": "voltage_divider", "vin": 10, "r1": 1, "r2": 1})
    assert out and validate_diagram(out) == []
    swing = diagram_for_run(None, "smib-swing-study", {})
    assert swing and validate_diagram(swing) == []


def test_study_recipe_dispatch_coverage() -> None:
    assert len(STUDY_BUILDERS) == 34
    assert not _NONE_RECIPES & set(STUDY_BUILDERS)


def test_new_study_diagrams_validate_or_none() -> None:
    sample_ids = [
        "rectifier-1ph-study",
        "boost-converter-study",
        "idmt-relay-study",
        "fourier-series-study",
        "resonance-study",
        "routh-hurwitz-study",
        "line-parameters-study",
    ]
    for rid in sample_ids:
        meta = load_recipe_meta(rid)
        problem = dict(meta.get("sample_problem") or {})
        problem.pop("expected", None)
        problem.pop("tol", None)
        diagram = diagram_for_run(None, rid, problem)
        if rid in _NONE_RECIPES:
            assert diagram is None
        else:
            assert diagram is not None
            assert validate_diagram(diagram) == []


def test_all_study_builders_under_point_cap() -> None:
    for rid, builder in STUDY_BUILDERS.items():
        meta = load_recipe_meta(rid)
        problem = {k: v for k, v in (meta.get("sample_problem") or {}).items() if k not in ("expected", "tol")}
        diagram = builder(problem)
        assert diagram is not None
        for panel in diagram.get("panels") or []:
            if panel.get("kind") != "waveform":
                continue
            for series in panel.get("series") or []:
                assert len(series.get("points") or []) <= 4000


def test_unknown_circuit_gets_no_drawing() -> None:
    """A circuit from a photo or a file used to be drawn as a series RLC circuit, whatever it was."""
    assert diagram_for_run(None, "simulate-circuit", {"cir": "* x\nV1 1 0 1\nR1 1 0 1\n"}) is None


def test_drawing_of_an_older_arc_is_made_again(tmp_path) -> None:
    problem = {"bridge": "wheatstone", "r1": 100, "r2": 200, "r3": 50}
    (tmp_path / "diagram.json").write_text('{"schema": "arc.diagram.v1", "panels": [{"kind": "schematic"}]}', encoding="utf-8")
    fresh = saved_diagram(tmp_path, "bridge-balance-study", problem)
    assert [p["kind"] for p in fresh["panels"]] == ["schematic", "waveform"]
    assert saved_diagram(tmp_path, "bridge-balance-study", problem) == fresh
    assert saved_diagram(tmp_path / "none", "bridge-balance-study", problem) == {}


def test_changed_circuit_is_drawn_with_its_new_values(tmp_path) -> None:
    from electrical_engineer.circuit.graph import series_rlc_graph, write_graph

    write_graph(tmp_path, series_rlc_graph(5, 20, 0.02, 1e-6))
    problem = {"kind": "series_rlc", "v_step": 10, "r_ohm": 10, "l_h": 0.01, "c_f": 1e-4}
    parts = diagram_for_run(tmp_path, "series-rlc-transient", problem)["panels"][0]["components"]
    assert {p["id"]: p.get("value") for p in parts if p["id"] in "vrlc"} == {"v": "5 V", "r": "20 Ω", "l": "0.02 H", "c": "1 µF"}
    assert [p["kind"] for p in diagram_for_run(tmp_path, "simulate-circuit", {})["panels"]] == ["schematic", "waveform"]


def test_drawing_survives_a_figure_that_cannot_be_made() -> None:
    d = diagram_for_run(None, "boost-converter-study", {"vin": 12, "d": 2})
    assert [p["kind"] for p in d["panels"]] == ["schematic"]


def test_rectifier_curve_has_the_average_of_the_answer() -> None:
    from electrical_engineer.visual_kit.figures import rectifier

    for phases, volts in ((1, "v_rms"), (3, "v_ll_rms")):
        for topology in ("half", "full"):
            for load in ("R", "continuous"):
                panels = rectifier({volts: 230, "alpha_deg": 30, "topology": topology, "load": load}, phases)
                assert panels, (phases, topology, load)
                points = panels[0]["series"][0]["points"]
                mean = sum(y for _, y in points) / len(points)
                assert abs(mean - panels[0]["hlines"][0]["y"]) < 7, (phases, topology, load)


def test_figure_files_leave_out_the_example_of_an_engine(tmp_path) -> None:
    from electrical_engineer.ui_server.run_figures import figure_files

    for name in ("bode.png", "step.png"):
        (tmp_path / name).write_bytes(b"png")
    (tmp_path / "protection_tables.json").write_text('{"ct_ratio": 60}', encoding="utf-8")
    (tmp_path / "power_tables.json").write_text('{"buses": []}', encoding="utf-8")
    assert figure_files(tmp_path, {}) == []
    assert figure_files(tmp_path, {"tf": "1/(s+1)"}) == ["bode.png", "step.png"]
    assert figure_files(tmp_path, {"ct_primary_a": 300}) == ["protection_tables.json"]
