"""The LTspice engine, checked with a stand-in program and hand-made result files.

No real LTspice is run here: these tests pin what Arc sends and how it reads the documented format.
"""

from __future__ import annotations

import math
import os
import struct
import sys
import time
from pathlib import Path

import numpy as np
import pytest

from electrical_engineer.circuit.graph import series_rlc_graph
from electrical_engineer.circuit.simulate_graph import simulate_graph
from electrical_engineer.engines import ltspice_runner, spice_runner
from electrical_engineer.engines.spice_raw import RawFileError, read_raw

NAMES = [("time", "time"), ("V(1)", "voltage"), ("V(2)", "voltage"), ("I(L1)", "device_current"), ("I(R1)", "device_current")]
ROWS = [[0.0, 10.0, 0.0, 0.5, 0.5], [-0.001, 10.0, 8.0, 0.25, 0.25], [0.002, 10.0, 12.0, 0.0, 0.0], [0.003, 10.0, 10.0, 0.0, 0.0]]


def _raw(names, rows, *, form: str, encoding: str = "utf-16-le", flags: str = "real forward", plot: str = "Transient Analysis") -> bytes:
    """A result file built by hand. ``form``: mixed (LTspice), double (ngspice), complex or ascii."""
    head = [
        "Title: * test", "Date: Fri Dec 25 00:00:00 2026", f"Plotname: {plot}", f"Flags: {flags}",
        f"No. Variables: {len(names)}", f"No. Points: {len(rows):12d}", "Offset:   0.0", "Variables:",
        *[f"\t{i}\t{n}\t{k}" for i, (n, k) in enumerate(names)],
    ]  # fmt: skip
    if form == "ascii":
        def cell(v):
            return f"{v.real:.17g},{v.imag:.17g}" if isinstance(v, complex) else f"{v:.17g}"

        body = [f"{i}\t\t" + "\n\t".join(cell(v) for v in row) for i, row in enumerate(rows)]
        return ("\n".join([*head, "Values:", *body]) + "\n").encode(encoding)
    out = ("\n".join([*head, "Binary:"]) + "\n").encode(encoding)
    for row in rows:
        if form == "complex":
            out += b"".join(struct.pack("<dd", complex(v).real, complex(v).imag) for v in row)
        elif form == "double":
            out += struct.pack(f"<{len(row)}d", *row)
        else:
            out += struct.pack(f"<d{len(row) - 1}f", *row)
    return out


@pytest.mark.parametrize("form", ["mixed", "double", "ascii"])
@pytest.mark.parametrize("encoding", ["utf-16-le", "latin-1"])
def test_reads_real_results(form: str, encoding: str) -> None:
    (plot,) = read_raw(_raw(NAMES, ROWS, form=form, encoding=encoding))
    assert plot.names[2] == "V(2)" and plot.kinds[3] == "device_current"
    assert plot.column("time").tolist() == [0.0, 0.001, 0.002, 0.003], "LTspice's minus sign on a time is a marker"
    assert plot.column("v(2)").tolist() == [0.0, 8.0, 12.0, 10.0]
    assert plot.column("v(9)") is None


@pytest.mark.parametrize("form", ["complex", "ascii"])
def test_reads_frequency_results(form: str) -> None:
    names = [("frequency", "frequency"), ("V(out)", "voltage")]
    rows = [[complex(10), 3 + 4j], [complex(100), -1j]]
    (plot,) = read_raw(_raw(names, rows, form=form, flags="complex forward log", plot="AC Analysis"))
    assert plot.column("v(out)").tolist() == [3 + 4j, -1j]


@pytest.mark.parametrize("form", ["double", "ascii"])
def test_reads_several_plots_from_one_file(form: str) -> None:
    op = _raw(NAMES[1:3], [[1.5, 2.5]], form=form, encoding="latin-1", plot="Operating Point")
    plots = read_raw(op + _raw(NAMES, ROWS, form=form, encoding="latin-1"))
    assert [p.title for p in plots] == ["Operating Point", "Transient Analysis"]
    assert plots[0].data.tolist() == [[1.5, 2.5]]


GOOD = _raw(NAMES, ROWS, form="mixed")


@pytest.mark.parametrize(
    "data",
    [
        b"nonsense",
        GOOD[:-3],
        GOOD + b"1234",
        GOOD.replace("No. Points:".encode("utf-16-le"), "No. Pebbles".encode("utf-16-le")),
        _raw(NAMES, ROWS, form="ascii", encoding="latin-1")[:-20],
        _raw(NAMES, ROWS, form="ascii", encoding="latin-1").replace(b"0.25", b"oops"),
        _raw(NAMES, ROWS, form="mixed", flags="real forward stepped"),
        _raw(NAMES, ROWS, form="mixed", encoding="latin-1").replace(b"No. Points:            4", b"No. Points: 999999999999"),
    ],
)
def test_damaged_results_are_refused(data: bytes) -> None:
    with pytest.raises(RawFileError):
        read_raw(data)


@pytest.fixture
def fake(tmp_path: Path, monkeypatch):
    """A stand-in LTspice: saves what it was asked, then writes the result file it was given."""
    home = tmp_path / "fake ltspice"
    home.mkdir()
    script = home / "fake.py"
    script.write_text(
        "import pathlib, shutil, sys, time\n"
        "home = pathlib.Path(__file__).parent\n"
        "(home / 'args.txt').write_text('\\n'.join(sys.argv[1:]))\n"
        "deck = pathlib.Path(sys.argv[-1])\n"
        "shutil.copy(deck, home / 'deck.cir')\n"
        "if (home / 'hang').exists(): time.sleep(20)\n"
        "deck.with_suffix('.log').write_bytes('Fatal Error: test log'.encode('utf-16-le'))\n"
        "if (home / 'result.raw').exists(): shutil.copy(home / 'result.raw', deck.with_suffix('.raw'))\n",
        encoding="utf-8",
    )
    if os.name == "nt":
        exe = home / "ltspice.cmd"
        exe.write_text(f'@"{sys.executable}" "{script}" %*\n', encoding="utf-8")
    else:
        exe = home / "ltspice"
        exe.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{script}" "$@"\n', encoding="utf-8")
        exe.chmod(0o755)
    for module in (ltspice_runner, spice_runner):
        monkeypatch.setattr(module, "ltspice_executable", lambda: str(exe))
    monkeypatch.setattr(spice_runner, "_ngspice_executable", lambda: None)
    return home


def _rlc_rows(r=10.0, l=0.01, c=1e-4, v=10.0, n=2001, stop=0.02):
    """Exact series-RLC step response, standing in for a simulator's answer."""
    t = np.linspace(0, stop, n)
    a, w0 = r / (2 * l), 1 / math.sqrt(l * c)
    wd = math.sqrt(w0**2 - a**2)
    vc = v * (1 - np.exp(-a * t) * (np.cos(wd * t) + a / wd * np.sin(wd * t)))
    i = v / (wd * l) * np.exp(-a * t) * np.sin(wd * t)
    names = [("time", "time"), ("V(1)", "voltage"), ("V(2)", "voltage"), ("V(3)", "voltage"), ("I(L1)", "device_current"), ("I(V1)", "device_current")]
    return names, np.column_stack([t, np.full(n, v), v - r * i, vc, i, -i]).tolist(), v * (1 + math.exp(-a * math.pi / wd)), math.pi / wd


@pytest.mark.parametrize("form", ["mixed", "ascii"])
def test_a_drawing_runs_on_ltspice_when_ngspice_is_missing(fake: Path, tmp_path: Path, form: str) -> None:
    names, rows, peak, t_peak = _rlc_rows()
    (fake / "result.raw").write_bytes(_raw(names, rows, form=form))
    assert spice_runner.simulator_status()["backend"] == "ltspice" and spice_runner.spice_available()
    graph = series_rlc_graph(vin=10, r_ohm=10, l_h=0.01, c_f=1e-4)
    out = simulate_graph(graph, {"analysis": "tran", "kind": "series_rlc", "t_stop": 0.02, "vin": 10}, run_dir=tmp_path / "run")

    assert out["ok"] and out["tool"] == "ltspice" and out["unchecked"] is False
    assert out["simulated"] == pytest.approx(peak, rel=1e-4) and out["t_peak_s"] == pytest.approx(t_peak, rel=1e-3)
    assert {"v(1)", "v(3)", "l1#branch", "v1#branch"} <= set(out["vectors"]), "ngspice's names, so the dock finds them"
    assert out["trace"]["vc_trace_ms"][-1][0] == pytest.approx(20.0) and out["settling_2pct_entry_s"] > t_peak
    assert (tmp_path / "run" / "artifact.svg").is_file()

    args = (fake / "args.txt").read_text().splitlines()
    assert args[0] == "-b" and args[1].endswith("run.cir") and len(args) == 2
    deck = (fake / "deck.cir").read_text()
    assert ".control" not in deck and "_arc_out" not in deck and "print" not in deck
    assert ".tran 2e-05 0.02 0 2e-05" in deck and deck.rstrip().endswith(".end")


def test_steady_and_frequency_runs(fake: Path, tmp_path: Path) -> None:
    names = [("V(1)", "voltage"), ("V(2)", "voltage")]
    (fake / "result.raw").write_bytes(_raw(names, [[10.0, 5.0]], form="mixed", flags="real", plot="Operating Point"))
    cir = "* d\nV1 1 0 10\nR1 1 2 1k\nR2 2 0 1k\n.end\n"
    out = spice_runner.run_spice_netlist(cir, tmp_path, {"probe_node": 2})
    assert out["value"] == 5.0 and "vectors" not in out
    assert ".op" in (fake / "deck.cir").read_text().splitlines()
    assert spice_runner.run_spice_netlist(cir, tmp_path, {"probe": "v(1,2)"})["value"] == 5.0

    names = [("frequency", "frequency"), ("V(2)", "voltage")]
    (fake / "result.raw").write_bytes(_raw(names, [[1000 + 0j, 3 - 4j]], form="complex", flags="complex forward"))
    ask = {"probe_node": 2, "analysis": "ac", "f_hz": 1000}
    assert "AC size" in spice_runner.run_spice_netlist(cir, tmp_path, ask)["error"]
    out = spice_runner.run_spice_netlist(cir.replace("0 10", "0 AC 10"), tmp_path, ask)
    assert out["value"] == 5.0 and ".ac lin 1 1000.0 1000.0" in (fake / "deck.cir").read_text()


def test_failures_are_plain_and_unchecked(fake: Path, tmp_path: Path, monkeypatch) -> None:
    cir = "* d\nV1 1 0 10\nR1 1 0 1k\n.end\n"
    out = spice_runner.run_spice_netlist(cir, tmp_path, {})
    assert not out["ok"] and out["unchecked"] and out["error"] == "LTspice gave no result"
    assert "Fatal Error: test log" in out["detail"]
    (fake / "result.raw").write_bytes(b"rubbish")
    assert "could not be read" in spice_runner.run_spice_netlist(cir, tmp_path, {})["error"]
    (fake / "result.raw").write_bytes(GOOD)
    assert "probe" in spice_runner.run_spice_netlist(cir, tmp_path, {"probe": "v(77)"})["error"]
    (fake / "hang").touch()
    monkeypatch.setattr(ltspice_runner, "TIMEOUT_S", 1)
    started = time.monotonic()
    out = spice_runner.run_spice_netlist(cir, tmp_path, {})
    assert "did not finish within 1 s" in out["error"] and time.monotonic() - started < 40


def test_ngspice_stays_first(fake: Path, monkeypatch) -> None:
    monkeypatch.setattr(spice_runner, "_ngspice_executable", lambda: "ngspice")
    assert spice_runner.simulator_status()["backend"] == "ngspice"


@pytest.mark.parametrize(
    ("platform", "env", "expected"),
    [
        ("win32", {"ProgramFiles": "P", "LOCALAPPDATA": "L"}, ["P/ADI/LTspice/LTspice.exe", "L/Programs/ADI/LTspice/LTspice.exe", "P/LTC/LTspiceXVII/XVIIx64.exe"]),
        ("darwin", {}, ["/Applications/LTspice.app/Contents/MacOS/LTspice"]),
        ("linux", {}, []),
    ],
)
def test_usual_places(platform: str, env: dict, expected: list[str], monkeypatch) -> None:
    monkeypatch.setattr(ltspice_runner.sys, "platform", platform)
    for key in ("ProgramFiles", "ProgramW6432", "ProgramFiles(x86)", "LOCALAPPDATA"):
        monkeypatch.delenv(key, raising=False)
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    places = [p.as_posix() for p in ltspice_runner._usual_places()]
    assert [p for p in places if p in expected] == expected and bool(places) == bool(expected)
