"""With a real ngspice: it writes no file of its own, and ordinary netlists run."""

from __future__ import annotations

from pathlib import Path

import pytest

from electrical_engineer.circuit.graph import divider_graph
from electrical_engineer.circuit.netlist import CompileError, compile_netlist
from electrical_engineer.engines.spice_runner import run_spice_netlist, spice_available

pytestmark = pytest.mark.skipif(not spice_available(), reason="ngspice is not installed")

DECK = "* t\nV1 1 0 DC 10\nR1 1 2 1k\nR2 2 0 1k\n"
# Run in the test's own folder; <out> is a file there. Each one makes ngspice write <out> when nothing stops it.
SHELL = "shell echo canary> <out>"


@pytest.fixture
def out(tmp_path: Path, monkeypatch) -> str:
    """The canary file, by a path without spaces that is right from any working folder."""
    monkeypatch.chdir(tmp_path)
    path = str(tmp_path / "canary.txt")
    if " " in path:
        import ctypes

        buf = ctypes.create_unicode_buffer(600)
        ctypes.windll.kernel32.GetShortPathNameW(str(tmp_path), buf, 600)
        path = buf.value + "\\canary.txt"
    assert " " not in path
    return path


def _quiet(run) -> None:
    try:
        run()
    except CompileError:
        pass


@pytest.mark.parametrize(
    "probe",
    [
        f"v(2)\n{SHELL}",
        f"v(2); {SHELL}",
        f"v(2) ; {SHELL}",
        "v(2) `echo canary> <out>`",
        "v(2) > <out>",
        "v(2) $(echo canary> <out>)",
    ],
    ids=["newline", "semicolon", "space-semicolon", "backquote", "redirect", "dollar-paren"],
)
def test_probe(out: str, tmp_path: Path, probe: str) -> None:
    run_spice_netlist(DECK + ".end\n", tmp_path, {"probe": probe.replace("<out>", out)})
    assert not Path(out).exists()


@pytest.mark.parametrize("field", ["value", "refdes", "id"])
@pytest.mark.parametrize(
    "tail",
    [f"\n.control\n{SHELL}\n.endc\n*", f"\n*#{SHELL}\n*", f"; {SHELL}", "\n.include <inc>\n*", "{`echo canary> <out>`}"],
    ids=["control", "star-hash", "semicolon", "include", "brace-backquote"],
)
def test_part(out: str, tmp_path: Path, field: str, tail: str) -> None:
    (tmp_path / "x.inc").write_text(f".control\n{SHELL}\n.endc\n".replace("<out>", out))
    graph = divider_graph()
    part = graph["nodes"][1]
    lead = {"value": "1k", "refdes": "R7 1 2 1k", "id": "R7 1 2 1k"}[field]
    part[field] = lead + tail.replace("<out>", out).replace("<inc>", "x.inc")
    if field == "id":
        del part["refdes"]
        for edge in graph["edges"]:
            for end in ("from", "to"):
                edge[end] = edge[end].replace("r1.", part["id"] + ".")
    _quiet(lambda: run_spice_netlist(compile_netlist(graph), tmp_path, {"probe": "v(1)"}))
    assert not Path(out).exists()


@pytest.mark.parametrize(
    "text",
    [
        f"{DECK}.control\nop\n{SHELL}\n.endc\n.end\n",
        f"{DECK}.end\n.control\nop\n{SHELL}\n.endc\n",
        f"{DECK}.CONTROL\nop\necho canary > <out>\n.ENDC\n.end\n",
        f"{DECK}.control\nop\nwrite <out> v(2)\n.endc\n.end\n",
        f"{DECK}*#{SHELL}\n.end\n",
        f"{DECK}* #{SHELL}\n.end\n",
        f"{DECK}.end\n*#{SHELL}\n",
        f"*ng_script\n{SHELL}\n",
        f"{DECK}.include <inc>\n.end\n",
        f"{DECK}.INC <inc>\n.end\n",
        f"{DECK}.lib <lib> tt\n.end\n",
        f"{DECK}.param x={{`{SHELL}`}}\n.end\n",
        f"{DECK}R3 1 2 {{`echo canary> <out>`}}\n.end\n",
        f"{DECK}{SHELL}\n.end\n",
        f"{DECK}R3 1 2 1k ; {SHELL}\n.end\n",
        f"{DECK}R3 1 2 1k ;\n.control\n{SHELL}\n.endc\n.end\n",
        f"{DECK}R3 1 2 1k $ {SHELL}\n.end\n",
    ],
    ids=[
        "control", "control-after-end", "upper-control-echo", "control-write", "star-hash", "star-space-hash",
        "star-hash-after-end", "ng-script", "include", "inc", "lib", "param-backquote", "value-backquote",
        "bare-command", "semicolon-comment", "comment-then-control", "dollar-comment",
    ],
)  # fmt: skip
def test_netlist(out: str, tmp_path: Path, text: str) -> None:
    block = f".control\nop\n{SHELL}\n.endc\n"
    (tmp_path / "x.inc").write_text(block.replace("<out>", out))
    (tmp_path / "x.lib").write_text(f".lib tt\n{block}.endl tt\n".replace("<out>", out))
    folder = tmp_path.as_posix() if " " not in str(tmp_path) else str(Path(out).parent)
    text = text.replace("<out>", out).replace("<inc>", folder + "/x.inc").replace("<lib>", folder + "/x.lib")
    run_spice_netlist(text, tmp_path, {"probe": "v(2)"})
    assert not Path(out).exists()


def test_spiceinit_in_the_working_folder_is_not_run(out: str, tmp_path: Path) -> None:
    for name in (".spiceinit", "spice.rc"):
        (tmp_path / name).write_text(SHELL.replace("<out>", out) + "\n")
    got = run_spice_netlist(DECK + ".end\n", tmp_path, {"probe": "v(2)"})
    assert not Path(out).exists()
    assert got["ok"] and got["value"] == pytest.approx(5)


def test_an_ordinary_commented_netlist_runs(tmp_path: Path) -> None:
    text = "* divider\n*### parts ###\nV1 1 0 DC 10 ; supply\nR1 1 2 1k $ top\nR2 2 0 1k // bottom\n; done\n.end\n"
    got = run_spice_netlist(text, tmp_path, {"probe": "v(2)"})
    assert got["ok"] and got["value"] == pytest.approx(5)


def test_values_and_names_students_write(tmp_path: Path) -> None:
    text = (
        "* from LTspice; see .tran and .ac in part b, no .control needed\nV1 file 0 10V\nR1 file 2 1kΩ\n"
        "R2 2 0\n+ 1k\nC1 2 0 4.7µF\nD1 0 2 DX\n.model DX D(Is=1e-14\n+ mfg=Acme type=silicon)\n.backanno\n.save v(file)\n.end\n"
    )
    got = run_spice_netlist(text, tmp_path, {"probe": "v(2)"})
    assert got["ok"] and got["value"] == pytest.approx(5)
