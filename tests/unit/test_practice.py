import math

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.engines.solvers.forms import form
from electrical_engineer.engines.solvers.practice import PRACTICE, mark, question
from electrical_engineer.ui_server.app import create_app
from electrical_engineer.ui_server.solve_routes import read_problem, work_out


@pytest.mark.parametrize("solver", PRACTICE)
def test_every_question_can_be_solved_and_states_all_it_uses(solver: str) -> None:
    fields = {f["name"]: f for f in form(solver)["fields"]}
    assert set(PRACTICE[solver]) <= set(fields)
    seen = set()
    for seed in range(60):
        problem = read_problem(solver, question(solver, seed))
        out = work_out(problem)
        assert math.isfinite(out["value"]) and (out["value"] or solver == "routh_hurwitz"), problem
        for row in out["also"]:
            assert (row["label"], row["value"]) not in {("Region", "saturation"), ("Region", "cutoff"), ("Held at the supply limit", "yes")}, problem
        seen.add(repr(sorted(problem.items())))
    assert len(seen) >= 5
    assert question(solver, 3) == question(solver, 3)


def test_marking_and_hints() -> None:
    assert mark(10.1, 10) == (True, "")
    assert mark(-8, -8.05)[0]
    for wrong, words in [(-10, "sign"), (10.6, "digits until"), (10_000, "prefixes"), (17.32, "√3"), (7.071, "√2"), (62.83, "2π"), (30, "all three"), (5, "exactly 2"), (0.1, "")]:
        right, hint = mark(wrong, 10, "V")
        assert not right and words in hint, (wrong, hint)
    assert "percent" in mark(0.163, 16.3, "%")[1]
    assert mark(0, 10) == (False, "")
    assert mark(3, -4.25, "%") == (False, "") and mark(-7.07, 10, "V") == (False, "")
    assert mark(2, 2, whole=True)[0] and not mark(2.01, 2, whole=True)[0] and mark(0, 0, whole=True)[0]


def test_the_answer_is_not_sent_with_the_question(tmp_path) -> None:
    client = TestClient(create_app(tmp_path))
    asked = client.get("/api/practice/idmt_relay_time?seed=4").json()
    assert set(asked) == {"about", "given", "quantity", "unit", "formulas"}
    right = work_out(read_problem("idmt_relay_time", question("idmt_relay_time", 4)))["value"]
    assert client.post("/api/practice/idmt_relay_time?seed=4", json={"answer": right * 1.5}).json()["answer"] is None
    assert client.post("/api/practice/idmt_relay_time?seed=4", json={"answer": right}).json()["right"] is True
    assert client.post("/api/practice/idmt_relay_time?seed=4", json={"show": True}).json()["answer"]["value"] == right
    assert client.post("/api/practice/idmt_relay_time?seed=4", json={"answer": "x"}).status_code == 422
    assert client.get("/api/practice/nope").status_code == 404
