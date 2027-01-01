"""Power Systems Studio: the hand-worked case, the "verified" rule, dark parts, sessions and routes."""

from __future__ import annotations

import cmath
import math
import random
import threading

import pytest

from electrical_engineer.engines import bus_network
from electrical_engineer.power_studio import compute, mcp_tools, state
from electrical_engineer.studio_kernel import registry


def _hand(mw: float = 96.0) -> dict:
    """V1 = 1, Z = j0.28 per unit, load 0.96: base 100 MVA at 10 kV makes 1 ohm one per unit."""
    return state.validate({
        "title": "Two buses",
        "base": {"mva": 100, "kv": 10},
        "buses": [
            {"id": "b1", "name": "Supply", "kind": "supply", "x": 10, "y": 50},
            {"id": "b2", "name": "Town", "kind": "house", "x": 90, "y": 50},
        ],
        "lines": [{"id": "l1", "from": "b1", "to": "b2", "r_ohm": 0, "x_ohm": 0.28, "open": False}],
        "loads": {"b2": {"mw": mw, "mvar": 0}},
        "capacitors": {},
    })


def _numbers(results: dict) -> list[dict]:
    rows = [*results["buses"], *results["lines"], results["totals"] or {}]
    found = [v for row in rows for v in row.values() if isinstance(v, dict)]
    return found + [results["lowest"]["v_pu"]] if results["lowest"] else found


def _bus(results: dict, ident: str) -> dict:
    return next(b for b in results["buses"] if b["id"] == ident)


def _line(results: dict, ident: str) -> dict:
    return next(ln for ln in results["lines"] if ln["id"] == ident)


def test_hand_worked_load_flow() -> None:
    r = compute.answer(_hand(), limit=True)
    town = _bus(r, "b2")
    assert town["v_pu"]["value"] == pytest.approx(0.96, abs=1e-9)
    assert town["angle_deg"]["value"] == pytest.approx(-16.26, abs=0.005)
    assert town["v_kv"]["value"] == pytest.approx(9.6)
    line = _line(r, "l1")
    assert line["p_from_mw"]["value"] == pytest.approx(96) and line["p_to_mw"]["value"] == pytest.approx(-96)
    assert line["current_a"]["value"] == pytest.approx(100 / math.sqrt(3) / 10 * 1000)  # 1 per unit
    assert line["flows_towards"] == "to"
    assert r["status"] == "verified" and all(v["status"] == "verified" for v in _numbers(r))
    assert r["balance"]["ok"]
    # r = 0, unity power factor: the most it can carry is V^2 / 2X.
    assert r["limit"]["times"]["value"] == pytest.approx(1 / (2 * 0.28) / 0.96, rel=1e-3)
    assert r["limit"]["status"] == "verified"


@pytest.mark.parametrize("method", [bus_network.newton, bus_network.sweep])
def test_the_low_voltage_solution_is_refused(method) -> None:
    for mw in (0.96, 1.5, 1.78):
        v = method(2, [(0, 1, 0.28j)], [0, mw], [0, 0])[0][1]
        high = math.sqrt((1 + math.sqrt(1 - 4 * (0.28 * mw) ** 2)) / 2)  # 0.28 is the other root at 0.96
        assert abs(v) == pytest.approx(high, abs=1e-9)
    assert method(2, [(0, 1, 0.28j)], [0, 1.8], [0, 0]) is None


def _random_network(rng: random.Random, loop: bool) -> dict:
    n = rng.randint(3 if loop else 2, 6)
    pairs = [(rng.randrange(k), k) for k in range(1, n)]
    if loop:
        spare = [(a, b) for b in range(n) for a in range(b) if (a, b) not in pairs]
        pairs += rng.sample(spare, min(len(spare), rng.randint(1, 2)))
    buses = [{"id": f"b{i + 1}", "name": f"Bus {i + 1}", "kind": "house" if i else "supply", "x": 10 * i, "y": 50}
             for i in range(n)]
    loads = {f"b{i + 1}": {"mw": rng.uniform(0, 2), "mvar": rng.uniform(-0.3, 1)} for i in range(1, n)}
    if n > 2:
        buses[-1]["kind"] = "wind"
        loads[f"b{n}"] = {"mw": -rng.uniform(0, 2), "mvar": 0.0}
    return state.validate({
        "title": "Random",
        "base": {"mva": 10, "kv": 11},
        "buses": buses,
        "lines": [{"id": f"l{k}", "from": f"b{a + 1}", "to": f"b{b + 1}", "r_ohm": rng.uniform(0.05, 0.9),
                   "x_ohm": rng.uniform(0.2, 2.2), "open": False} for k, (a, b) in enumerate(pairs, 1)],
        "loads": loads,
        "capacitors": {"b2": rng.uniform(0.1, 1.5)} if rng.random() < 0.4 else {},
    })


def test_sixty_random_networks_agree_both_ways() -> None:
    rng = random.Random(2027)
    for n in range(60):
        d = _random_network(rng, loop=n % 3 == 0)
        r = compute.answer(d)
        assert r["solved"] and r["status"] == "verified" and r["balance"]["ok"], (n, r.get("reason"), d)
        assert all(v["status"] == "verified" for v in _numbers(r)), (n, d)


def test_pandapower_as_a_third_opinion() -> None:
    pp = pytest.importorskip("pandapower")
    d = state.example_diagram("town")
    d["capacitors"] = {"b4": 1.0}
    net = pp.create_empty_network(sn_mva=d["base"]["mva"])
    at = {b["id"]: pp.create_bus(net, vn_kv=d["base"]["kv"]) for b in d["buses"]}
    pp.create_ext_grid(net, at["b1"], vm_pu=1.0)
    for ln in d["lines"]:
        pp.create_line_from_parameters(net, at[ln["from"]], at[ln["to"]], length_km=1, r_ohm_per_km=ln["r_ohm"],
                                       x_ohm_per_km=ln["x_ohm"], c_nf_per_km=0, max_i_ka=1)
    for bus, load in d["loads"].items():
        pp.create_load(net, at[bus], p_mw=load["mw"], q_mvar=load["mvar"])
    for bus, mvar in d["capacitors"].items():
        pp.create_shunt(net, at[bus], q_mvar=-mvar, p_mw=0)
    pp.runpp(net, numba=False, tolerance_mva=1e-10)
    r = compute.answer(d)
    for ident, i in at.items():
        assert _bus(r, ident)["v_pu"]["value"] == pytest.approx(net.res_bus.vm_pu[i], abs=1e-6)
        assert _bus(r, ident)["angle_deg"]["value"] == pytest.approx(net.res_bus.va_degree[i], abs=1e-4)
    assert r["totals"]["loss_mw"]["value"] == pytest.approx(net.res_line.pl_mw.sum(), abs=1e-6)


@pytest.mark.parametrize("line", ["l1", "l2", "l3", "l4"])
def test_a_ring_keeps_everything_lit_when_one_line_is_cut(line: str) -> None:
    r = compute.answer(state.trial(state.example_diagram("town"), {"lines": {line: {"open": True}}}))
    assert all(b["lit"] for b in r["buses"]) and r["unserved_mw"] == 0 and r["status"] == "verified"
    cut = _line(r, line)
    assert cut["open"] and not cut["lit"] and cut["p_from_mw"] is None


def test_a_cut_on_a_long_street_leaves_the_far_end_dark() -> None:
    r = compute.answer(state.trial(state.example_diagram("street"), {"lines": {"l2": {"open": True}}}))
    assert [b["lit"] for b in r["buses"]] == [True, True, False, False, False]
    assert _bus(r, "b4")["v_pu"] is None and _line(r, "l3")["lit"] is False
    assert r["solved"] and r["status"] == "verified" and "No power at: Second house" in r["message"]
    assert r["unserved_mw"] == pytest.approx(3.1) and r["totals"]["load_mw"]["value"] == pytest.approx(0.8)


def test_the_supply_alone_is_a_network() -> None:
    d = state.example_diagram("town")
    for ident in ("b2", "b3", "b4", "b5"):
        state.remove_bus(d, ident)
    r = compute.answer(state.validate(d), limit=True)
    assert r["status"] == "verified" and r["totals"]["supply_mw"]["value"] == 0
    assert r["limit"]["times"] is None and "no load" in r["limit"]["message"]


def test_collapse_is_reported_in_words() -> None:
    r = compute.answer(_hand(200))
    assert not r["solved"] and r["status"] == "verified" and "voltage collapses" in r["message"]
    assert r["totals"] is None and _bus(r, "b2")["v_pu"] is None and _bus(r, "b2")["lit"]
    # The limit comes without being asked: how much was possible.
    assert r["limit"]["times"]["value"] == pytest.approx(178.57 / 200, rel=1e-3)
    assert "could reach only 0.89" in r["limit"]["message"]


def test_the_stretched_example_is_close_to_collapse() -> None:
    r = compute.answer(state.example_diagram("stretched"), limit=True)
    assert r["solved"] and 1.05 < r["limit"]["times"]["value"] < 1.3 and r["limit"]["status"] == "verified"


def test_too_much_wind_has_no_limit_to_give() -> None:
    d = state.trial(state.example_diagram("town"), {"loads": {"b5": {"mw": -500}}})
    r = compute.answer(d)
    assert not r["solved"] and r["limit"]["times"] is None and "wind power" in r["limit"]["message"]


def test_a_capacitor_raises_the_voltage_and_follows_its_square() -> None:
    d = state.example_diagram("stretched")
    before = compute.answer(d)
    after = compute.answer(state.trial(d, {"capacitors": {"b3": 2}}))
    assert _bus(after, "b3")["v_pu"]["value"] > _bus(before, "b3")["v_pu"]["value"] + 0.05
    v = _bus(after, "b3")["v_pu"]["value"]
    assert after["totals"]["capacitor_mvar"]["value"] == pytest.approx(2 * v * v)
    assert after["status"] == "verified" and after["balance"]["ok"]


def test_supply_equals_load_plus_losses() -> None:
    t = compute.answer(state.example_diagram("town"))["totals"]
    val = {k: v["value"] for k, v in t.items()}
    assert val["supply_mw"] == pytest.approx(val["load_mw"] - val["generation_mw"] + val["loss_mw"])
    assert val["supply_mvar"] + val["capacitor_mvar"] == pytest.approx(val["load_mvar"] + val["loss_mvar"])
    assert val["generation_mw"] == pytest.approx(1.0) and val["loss_mw"] > 0


def test_a_broken_main_method_is_not_verified(monkeypatch) -> None:
    real = bus_network.newton

    def broken(*args):
        volts, flows = real(*args)
        return [volts[0], *(v * cmath.rect(1.01, 0) for v in volts[1:])], flows

    monkeypatch.setattr(bus_network, "newton", broken)
    r = compute.answer(_hand())
    assert r["status"] == "unchecked" and "different answers" in r["reason"]
    assert _bus(r, "b2")["v_pu"]["status"] == "unchecked"
    assert _line(r, "l1")["p_to_mw"]["status"] == "unchecked"


def test_without_the_second_method_nothing_is_verified(monkeypatch) -> None:
    monkeypatch.setattr(bus_network, "sweep", lambda *a: None)
    r = compute.answer(_hand(), limit=True)
    assert r["status"] == "unchecked" and "could not settle" in r["reason"]
    assert {v["status"] for v in _numbers(r)} == {"unchecked"} and r["limit"]["status"] == "unchecked"


@pytest.mark.parametrize(
    ("base", "line", "load"),
    [
        ({"mva": 0.1, "kv": 800}, {"r_ohm": 0, "x_ohm": 0.01}, {"mw": 0.0, "mvar": 0.4}),  # next to no impedance
        ({"mva": 0.1, "kv": 0.2}, {"r_ohm": 1000, "x_ohm": 1000}, {"mw": 10_000, "mvar": 10_000}),  # absurdly much
    ],
)
def test_extreme_values_give_an_answer(base: dict, line: dict, load: dict) -> None:
    d = _hand()
    d["base"], d["loads"]["b2"] = base, load
    d["lines"][0].update(line)
    r = compute.answer(state.validate(d), limit=True)
    assert r["solved"] == (load["mw"] == 0) and r["message"]


# --- sessions, tools, routes -----------------------------------------------------------------


def test_undo_and_redo(tmp_path) -> None:
    assert len(state.load_state(root=tmp_path)["buses"]) == 5
    assert not list(tmp_path.iterdir())  # reading writes nothing
    mcp_tools.run("set_load", {"bus": "b2", "mw": 3}, author="human", root=tmp_path)
    out = mcp_tools.run("cut", {"line": "l1"}, author="agent", root=tmp_path)
    assert out["can_undo"] and out["lines"][0]["open"] and out["last_author"] == "agent"
    assert mcp_tools.run("undo", {}, author="human", root=tmp_path)["lines"][0]["open"] is False
    assert mcp_tools.run("undo", {}, author="human", root=tmp_path)["loads"]["b2"]["mw"] == 1.5
    with pytest.raises(state.PowerStudioError, match="nothing to undo"):
        state.undo(author="human", root=tmp_path)
    assert state.redo(author="human", root=tmp_path)["loads"]["b2"]["mw"] == 3


def test_a_slider_drag_is_one_undo_step(tmp_path) -> None:
    for mw in (2, 2.5, 3):
        mcp_tools.run("set_load", {"bus": "b2", "mw": mw}, author="human", root=tmp_path)
    assert state.undo(author="human", root=tmp_path)["loads"]["b2"]["mw"] == 1.5


def test_building_a_network(tmp_path, monkeypatch) -> None:
    monkeypatch.chdir(tmp_path)

    def call(verb: str, **args) -> dict:
        out = registry.call_tool(f"power_studio_{verb}", args)
        assert out["ok"], out
        return out

    call("remove_bus", bus="b5")
    out = call("add_bus", kind="factory", x=80, y=80, name="Mill")
    assert out["buses"][-1]["id"] == "b5" and out["loads"]["b5"] == {"mw": 2.0, "mvar": 1.0}
    assert out["results"]["unserved_mw"] == 2 and not out["results"]["buses"][-1]["lit"]
    out = call("connect", **{"from": "b3", "to": "b5"})
    assert out["results"]["buses"][-1]["lit"] and out["lines"][-1]["x_ohm"] == 1.2
    assert call("move_bus", bus="b5", x=90, y=90)["buses"][-1]["x"] == 90
    assert call("rename_bus", bus="b5", name="Old mill")["buses"][-1]["name"] == "Old mill"
    assert call("set_capacitor", bus="b5", mvar=1)["capacitors"] == {"b5": 1.0}
    assert call("set_capacitor", bus="b5", mvar=0)["capacitors"] == {}
    assert call("set_base", mva=20)["base"] == {"mva": 20.0, "kv": 11.0}
    assert call("cut", line="l1")["lines"][0]["open"] and not call("mend", line="l1")["lines"][0]["open"]
    assert "l1" not in [ln["id"] for ln in call("disconnect", line="l1")["lines"]]
    assert "b5" not in call("set_load", bus="b5", mw=0, mvar=0)["loads"]
    out = call("remove_bus", bus="b5")
    assert len(out["buses"]) == 4 and all("b5" not in (ln["from"], ln["to"]) for ln in out["lines"])
    trial = call("compute", loads={"b4": {"mw": 500}}, limit=True)
    assert not trial["results"]["solved"] and trial["network"]["loads"]["b4"]["mw"] == 500
    assert call("get_state")["loads"]["b4"]["mw"] == 2.5  # nothing was saved
    assert call("get_state", limit=True)["results"]["limit"]["times"]["value"] > 1
    assert len(call("load_example", example="street")["buses"]) == 5
    assert call("reset")["buses"][1]["name"] == "North street"
    assert call("undo")["buses"][1]["name"] == "First house"
    assert call("redo")["buses"][1]["name"] == "North street"
    assert {t["name"] for t in mcp_tools.TOOL_DEFS} <= {t["name"] for t in registry.studio_tools()}


@pytest.mark.parametrize(
    ("verb", "args", "message"),
    [
        ("add_bus", {"kind": "supply", "x": 1, "y": 1}, "already a supply"),
        ("add_bus", {"kind": "castle", "x": 1, "y": 1}, "house, factory, wind"),
        ("add_bus", {"kind": "house", "x": 101, "y": 1}, "between 0 and 100"),
        ("add_bus", {"kind": "house"}, "Give 'x'"),
        ("remove_bus", {"bus": "b1"}, "supply stays"),
        ("remove_bus", {"bus": "b9"}, "There is no bus 'b9'"),
        ("rename_bus", {"bus": "b2", "name": " "}, "1 to 30 characters"),
        ("connect", {"from": "b1", "to": "b1"}, "two different buses"),
        ("connect", {"from": "b2", "to": "b1"}, "already have a line"),
        ("connect", {"from": "b1", "to": "b4", "x_ohm": 0}, "line reactance"),
        ("cut", {"line": "l9"}, "There is no line 'l9'"),
        ("set_load", {"bus": "b1", "mw": 1}, "not on the supply"),
        ("set_load", {"bus": "b2", "mw": -1}, "Only wind makes power"),
        ("set_load", {"bus": "b5", "mw": 1}, "negative load"),
        ("set_load", {"bus": "b2", "mw": math.nan}, "load to a number"),
        ("set_load", {"bus": "b2"}, "MW, Mvar or both"),
        ("set_capacitor", {"bus": "b2", "mvar": -1}, "capacitor to a number"),
        ("set_base", {"kv": "11"}, "base voltage"),
        ("set_base", {}, "base power"),
        ("load_example", {"example": "x"}, "no example"),
        ("load_example", {}, "Give 'example'"),
        ("compute", {"speed": 1}, "Nothing here is called"),
        ("compute", {"lines": {"l1": 5}}, "as an object"),
        ("compute", {"lines": {"l1": {"from": "b2"}}}, "open, r_ohm or x_ohm"),
        ("undo", {}, "nothing to undo"),
    ],
)
def test_bad_input_says_what_to_change(verb: str, args: dict, message: str, tmp_path, monkeypatch) -> None:
    monkeypatch.chdir(tmp_path)
    out = registry.call_tool(f"power_studio_{verb}", args)
    assert out["ok"] is False and message in out["error"], out
    if verb != "undo":
        assert not list(tmp_path.rglob("ps-*.json"))


def test_six_buses_at_most(tmp_path) -> None:
    mcp_tools.run("add_bus", {"kind": "house", "x": 1, "y": 1}, author="human", root=tmp_path)
    with pytest.raises(state.PowerStudioError, match="at most 6 buses"):
        mcp_tools.run("add_bus", {"kind": "house", "x": 1, "y": 1}, author="human", root=tmp_path)


def test_a_damaged_file_is_set_aside(tmp_path) -> None:
    state.replace_with("street", author="human", op="example:street", root=tmp_path)
    path = state.STORE.path("ps-default", tmp_path)
    path.write_text("{nonsense", encoding="utf-8")
    assert state.load_state(root=tmp_path)["buses"][1]["name"] == "North street"
    mcp_tools.run("cut", {"line": "l1"}, author="human", root=tmp_path)
    assert list(path.parent.glob("*.damaged-*"))


def test_routes(tmp_path) -> None:
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from electrical_engineer.ui_server.power_studio_routes import register_power_studio_routes

    app = FastAPI()
    register_power_studio_routes(app, root=tmp_path)
    client = TestClient(app)
    base = "/api/power-studio"
    first = client.get(f"{base}/state").json()
    assert first["revision"] == 1 and first["results"]["status"] == "verified" and first["results"]["limit"] is None
    assert client.get(f"{base}/state?limit=true").json()["results"]["limit"]["times"]["value"] > 1
    assert client.get(f"{base}/state?since=1").json() == {"revision": 1, "unchanged": True}
    assert client.post(f"{base}/undo").status_code == 409
    assert client.post(f"{base}/cut", json={"line": "l1"}).json()["lines"][0]["open"]
    assert client.post(f"{base}/mend", json={"line": "l1"}).status_code == 200
    assert client.post(f"{base}/set-load", json={"bus": "b2", "mw": 2}).json()["loads"]["b2"]["mw"] == 2
    assert client.post(f"{base}/set-load", json={"bus": "b2", "mw": "2"}).status_code == 400
    assert client.post(f"{base}/connect", json={}).status_code == 400
    assert client.post(f"{base}/cut", content=b"[1]").status_code == 400
    assert client.post(f"{base}/compute", json={"capacitors": {"b4": 1}}).json()["network"]["capacitors"] == {"b4": 1}
    assert client.post(f"{base}/undo").status_code == 200
    assert client.post(f"{base}/redo").status_code == 200
    assert len(client.post(f"{base}/example", json={"example": "stretched"}).json()["buses"]) == 3
    assert len(client.post(f"{base}/reset").json()["buses"]) == 5
    assert client.get(f"{base}/examples").json()["fields"]["mw"]["unit"] == "MW"
    assert client.get(f"{base}/state?session=a/b").status_code == 400


def test_an_edit_made_while_another_is_saved_is_kept(tmp_path) -> None:
    def load(bus: str, mw: float):
        return lambda d: state.set_load(d, bus, mw=mw)

    agent = threading.Thread(target=lambda: state.edit(None, load("b3", 4), author="agent", op="set_load", root=tmp_path))

    def meanwhile(diagram):  # the student's edit has been read but not saved yet
        agent.start()
        agent.join(0.5)
        load("b2", 3)(diagram)

    state.edit(None, meanwhile, author="human", op="set_load", root=tmp_path)
    agent.join(20)
    loads = state.load_state(root=tmp_path)["loads"]
    assert (loads["b2"]["mw"], loads["b3"]["mw"]) == (3, 4)
