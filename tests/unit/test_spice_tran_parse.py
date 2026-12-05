from electrical_engineer.engines.spice_runner import (
    _downsample_series,
    _parse_tran_all_vectors,
    _parse_tran_series,
)


def test_parse_ngspice_print_tran_table() -> None:
    stdout = """
Index   time            v(3)
0       0.000000e+00    0.000000e+00
1       8.706240e-06    1.234560e-01
2       3.627599e-03    1.162500e+01
"""
    rows = _parse_tran_series(stdout, "v(3)")
    assert len(rows) >= 2
    peak = max(v for _, v in rows)
    assert abs(peak - 11.625) < 0.1

def test_parse_print_all_uses_header_columns() -> None:
    # `print all v(3)` emits every node; time is column 1, v(3) is the last column.
    stdout = """
Index   time            V(1)            V(2)            V(3)
--------------------------------------------------------------------------------
0\t1.000000e-14\t1.000000e-01\t1.000000e-01\t1.000000e-23\t
1\t3.627599e-03\t1.000000e+01\t9.999167e+00\t1.163034e+01\t
Index   time            V(1)            V(2)            V(3)
--------------------------------------------------------------------------------
2\t5.000000e-03\t1.000000e+01\t1.000000e+01\t1.100000e+01\t
"""
    rows = _parse_tran_series(stdout, "v(3)")
    assert [r[0] for r in rows] == [1e-14, 3.627599e-03, 5e-03]
    t_peak, v_peak = max(rows, key=lambda r: r[1])
    assert t_peak == 3.627599e-03
    assert v_peak == 11.63034


def test_settling_is_last_band_entry_for_underdamped_rlc() -> None:
    # zeta = 0.5, wn = 1000 rad/s, 10 V step: analytic 2% settling is about 8.08 ms.
    # The response enters the band near 5.7 ms but leaves it again on the undershoot.
    import math

    from electrical_engineer.engines.spice_runner import _settling_2pct_last_entry

    zeta, wn, vs = 0.5, 1000.0, 10.0
    wd = wn * math.sqrt(1 - zeta * zeta)
    phi = math.acos(zeta)
    rows = []
    for i in range(1, 9070):
        t = i * 1e-6
        v = vs * (1 - math.exp(-zeta * wn * t) * math.sin(wd * t + phi) / math.sqrt(1 - zeta * zeta))
        rows.append((t, v))
    t_set = _settling_2pct_last_entry(rows, vs)
    assert t_set is not None
    assert abs(t_set * 1000 - 8.08) < 0.02


def test_parse_tran_all_vectors_includes_branch_currents() -> None:
    stdout = """
Index   time            V(1)            V(2)            V(3)            l1#branch       v1#branch
--------------------------------------------------------------------------------
0\t0.000000e+00\t0.000000e+00\t0.000000e+00\t0.000000e+00\t0.000000e+00\t0.000000e+00
1\t3.627599e-03\t1.000000e+01\t9.999167e+00\t1.163034e+01\t1.100000e-01\t-1.100000e-01
2\t2.000000e-02\t1.000000e+01\t1.000000e+01\t1.000000e+01\t1.000000e-03\t-1.000000e-03
"""
    vecs = _parse_tran_all_vectors(stdout)
    assert set(vecs) >= {"v(1)", "v(2)", "v(3)", "l1#branch", "v1#branch"}
    assert vecs["v(3)"][1] == (3.627599e-03, 11.63034)
    assert vecs["l1#branch"][1][1] == 0.11
    # Dedup first timestamp wins when a second table reprints index 0.
    stdout2 = stdout + "\n0\t0.000000e+00\t9.9\t9.9\t9.9\t9.9\t9.9\n"
    again = _parse_tran_all_vectors(stdout2)
    assert again["v(3)"][0] == (0.0, 0.0)


def test_downsample_preserves_peak_sample() -> None:
    # Peak sits off the stride grid so a naive stride would drop it.
    series = [(i * 1e-5, float(i % 17)) for i in range(5000)]
    peak_i = 1234
    series[peak_i] = (series[peak_i][0], 99.5)
    out = _downsample_series(series, max_points=200)
    assert len(out) <= 205
    assert max(v for _, v in out) == 99.5
    assert any(abs(t - series[peak_i][0]) < 1e-15 for t, _ in out)


def test_extract_sandbox_traces_ohm_law_and_labels() -> None:
    from electrical_engineer.circuit.sandbox_traces import extract_sandbox_traces

    graph = {
        "schema": "arc.circuit.v1",
        "nodes": [
            {"id": "vin", "type": "source_v", "refdes": "V1", "value": 10, "unit": "V", "x": 0, "y": 0, "rot": 90},
            {"id": "r1", "type": "resistor", "refdes": "R1", "value": 10, "unit": "ohm", "x": 0, "y": 0, "rot": 0},
            {"id": "l1", "type": "inductor", "refdes": "L1", "value": 0.01, "unit": "H", "x": 0, "y": 0, "rot": 0},
            {"id": "c1", "type": "capacitor", "refdes": "C1", "value": 1e-4, "unit": "F", "x": 0, "y": 0, "rot": 90},
            {"id": "gnd", "type": "ground", "refdes": "Gnd", "x": 0, "y": 0, "rot": 0},
        ],
        "edges": [
            {"id": "e1", "from": "vin.n1", "to": "r1.n1"},
            {"id": "e2", "from": "r1.n2", "to": "l1.n1"},
            {"id": "e3", "from": "l1.n2", "to": "c1.n1"},
            {"id": "e4", "from": "c1.n2", "to": "gnd.n1"},
            {"id": "e5", "from": "vin.n2", "to": "gnd.n1"},
        ],
    }
    # Matches series RLC node map: V1 n1=1, R1 n2/L1 n1=2, C1 n1=3, grounds=0
    vectors = {
        "v(1)": [[0.0, 10.0], [1.0, 10.0]],
        "v(2)": [[0.0, 9.0], [1.0, 9.5]],
        "v(3)": [[0.0, 0.0], [1.0, 11.63]],
        "l1#branch": [[0.0, 0.1], [1.0, 0.05]],
    }
    traces = extract_sandbox_traces(graph, vectors, cap_probe="v(3)")
    by_id = {t["id"]: t for t in traces}
    assert by_id["vc"]["label"] == "V(c)" and by_id["vc"]["defaultVisible"] is True
    assert by_id["vc"]["points"][1][1] == 11.63
    assert by_id["v1"]["label"] == "V(1)"
    assert abs(by_id["i_r1"]["points"][0][1] - 0.1) < 1e-9  # (10-9)/10
    assert by_id["i_l1"]["points"][0][1] == 0.1
