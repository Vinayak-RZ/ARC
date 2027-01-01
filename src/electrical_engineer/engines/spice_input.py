"""How circuit text is read before it goes to ngspice.

Every name, value, probe and whole netlist is checked against a short list of what a circuit needs.
Anything else is refused with the line it is on.
"""

from __future__ import annotations

import math
import re
from collections.abc import Iterator
from decimal import Decimal
from typing import Any

_NAME = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.+-]{0,63}")
_SCALES = {
    "meg": "1e6", "mil": "25.4e-6", "t": "1e12", "g": "1e9", "k": "1e3", "m": "1e-3",
    "u": "1e-6", "n": "1e-9", "p": "1e-12", "f": "1e-15", "": "1",
}  # fmt: skip
_VALUE = re.compile(r"([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d{1,3})?)(meg|mil|[tgkmunpf])?[a-z]{0,8}", re.IGNORECASE)
# Both micro signs are SPICE's "u". Both ohm signs are only a unit, and ngspice reads ASCII.
_SIGNS = str.maketrans({"\u00b5": "u", "\u03bc": "u", "\u2126": "", "\u03a9": "", "\ufeff": ""})
_VECTOR = r"[vi][a-z]{0,2}\(\s*[a-z0-9_][a-z0-9_.+-]*\s*(?:,\s*[a-z0-9_][a-z0-9_.+-]*\s*)?\)|[a-z0-9_][a-z0-9_.]*#branch"
_PROBE = re.compile(
    rf"(?:{_VECTOR}|(?:mag|db|ph|cph|real|re|imag|im|abs)\(\s*(?:{_VECTOR})\s*\))", re.IGNORECASE
)
# Cards that describe or measure the circuit.
_CARDS = frozenset(
    [".ac", ".dc", ".end", ".ends", ".four", ".global", ".ic", ".meas", ".measure", ".model", ".nodeset", ".noise", ".op", ".option", ".options", ".param", ".params", ".plot", ".print", ".probe", ".subckt", ".temp", ".tf", ".tran", ".width"]
)
# LTspice's own bookkeeping, a title, and .save, which would hide the voltage Arc asks for.
_LEFT_OUT = frozenset([".backanno", ".save", ".title"])
# Element letters. A and N (code models and compiled models) are not supported.
_ELEMENT = re.compile(r"[BCDEFGHIJKLMOQRSTUVWXZ][A-Za-z0-9_.+-]*", re.IGNORECASE)
_COMMANDS = frozenset(
    ["cd", "codemodel", "echo", "exit", "load", "osdi", "quit", "run", "set", "setenv", "shell", "source", "system", "unset", "wrdata", "write"]
)
# "R1 1 2 1k ; note" (LTspice, ngspice), "R1 1 2 1k $ note" and "R1 1 2 1k // note" (ngspice).
_COMMENT = re.compile(r";|(?:^|\s)(?:\$|//)")
_ODD = re.compile(r"[^A-Za-z0-9_ \t.,+*/=(){}\[\]':<>^#@-]")
_PAIR = re.compile(r"(\w+)\s*=\s*([^\s=]+)")

# Ordinary semiconductor and part models, with their settings.
_DIODE = "level is js jsw n ns rs trs trs1 trs2 tnom tref tt ttt1 ttt2 cjo cj0 cj cjp cjsw vj pb php vjsw m mj mjsw tm1 tm2 ikf ik ikr nbv area pj tlev tlevc eg gap1 gap2 xti cta ctc ctp tpb tvj tphp jtun jtunsw ntun xtitun keg kf af fc fcs bv ibv tcv isr nr ron roff vfwd vrev rrev epsilon revepsilon ilimit revilimit"
_BJT = "level is ibe ibc bf nf vaf va ikf ik nk ise c2 ne br nr var vb ikr isc c4 nc rb irb rbm re rc cje vje pe mje me tf xtf vtf itf ptf cjc vjc pc mjc mc xcjc tr cjs cjcs ccs csub vjs ps mjs ms iss ns subs xtb eg xti kf af fc tnom tref rco vo gamma qco tre1 tre2 trc1 trc2 trb1 trb2"
_MOS = "level version vto vt0 kp gamma phi lambda rd rs rg rds rsh cbd cbs is pb cgso cgdo cgbo cj mj cjsw mjsw js tox nsub nss nfs tpg xj ld wd xl xw uo u0 ucrit uexp utra vmax neff kf af fc delta theta eta kappa tnom nlev gdsnoi l w"
_JFET = "level vto vt0 beta b lambda rd rs cgs cgd pb is n isr nr alpha vk xti m fc tnom kf af vtotc betatce vtotce"
_MODELS = {
    kind: frozenset(names.split())
    for kind, names in {
        "d": _DIODE, "npn": _BJT, "pnp": _BJT, "nmos": _MOS, "pmos": _MOS, "njf": _JFET, "pjf": _JFET,
        "r": "level r res rsh tc1 tc2 tce defw narrow short dw dlr l w tnom kf af", "res": "r rsh tc1 tc2 tce defw narrow short tnom",
        "c": "c cap cj cjsw defw defl narrow short tc1 tc2 vc1 vc2 tnom di thick", "l": "l ind tc1 tc2 il1 il2 tnom csect dia length nt mu",
        "vdmos": "vto kp rd rs rg rds rb cgs cgdmax cgdmin a cjo m vj is n tt bv ibv nbv eg xti lambda mtriode subshift ksubthres theta fc tnom mu texp0 texp1 rq vq",
        "sw": "level vt vh ron roff lser vser ilimit", "csw": "it ih ron roff",
    }.items()
}  # fmt: skip
_RATINGS = frozenset(["mfg", "type", "iave", "vpk", "irms", "ipk", "vceo", "icrating", "vds", "qg"])  # LTspice labels
_OPTIONS = frozenset(
    ["abstol", "reltol", "vntol", "chgtol", "pivtol", "pivrel", "gmin", "gminsteps", "srcsteps", "trtol", "method", "maxord", "itl1", "itl2", "itl3", "itl4", "itl5", "itl6", "tnom", "temp", "cshunt", "rshunt", "gshunt", "defl", "defw", "defad", "defas", "minbreak", "ramptime", "scale", "noopiter", "acct", "noacct", "list", "nomod", "nopage", "node", "opts", "savecurrents", "keepopinfo", "klu", "sparse", "seed", "plotwinsize", "numdgt"]
)


class SpiceInputError(ValueError):
    """Text that may not be put in a netlist. The message is written for the student."""


def _refuse(what: str, text: Any) -> None:
    raise SpiceInputError(f"{what} not allowed in a netlist: {str(text)[:60]!r}")


def parse_value(text: str) -> float | None:
    """``1k``, ``4.7µF``, ``2.2Meg`` or ``10kΩ`` as a number, or None. SPICE ignores the unit; ``M`` is milli."""
    m = _VALUE.fullmatch(text.strip().translate(_SIGNS))
    if not m:
        return None
    value = float(Decimal(m[1]) * Decimal(_SCALES[(m[2] or "").lower()]))
    return value if math.isfinite(value) else None


def check_name(text: Any) -> str:
    if not _NAME.fullmatch(str(text)) or str(text).lower() in _COMMANDS:
        _refuse("name", text)
    return str(text)


def check_probe(text: str) -> None:
    if not _PROBE.fullmatch(text.strip(" ")):
        _refuse("probe", text)


def check_part(node: dict[str, Any]) -> dict[str, Any]:
    """One graph part whose name, value and pair may be copied into a netlist; a typed value is a number."""
    check_name(node.get("refdes") or node["id"])
    for name in str(node.get("pair") or "").split(" "):
        if name:
            check_name(name)
    value = node.get("value")
    if isinstance(value, str):
        value = parse_value(value)
    if (value is None) != (node.get("value") is None) or not (value is None or math.isfinite(value)):
        _refuse("value", node.get("value"))
    return {**node, "value": value}


def _statements(cir: str) -> Iterator[tuple[int, str]]:
    """(line number, text): comments removed, then ``+`` lines joined to the one before."""
    pending: tuple[int, str] | None = None
    for number, raw in enumerate(cir.splitlines(), start=1):
        line = _COMMENT.split(raw.strip().translate(_SIGNS), maxsplit=1)[0].strip()
        if not line or line.startswith("*"):
            continue
        if line.startswith("+") and pending:
            pending = (pending[0], f"{pending[1]} {line[1:].strip()}".strip())
            continue
        if pending:
            yield pending
        pending = (number, line)
    if pending:
        yield pending


def _model(line: str) -> tuple[str, str]:
    """(the ``.model`` line rebuilt from known settings, what is wrong with it)."""
    m = re.fullmatch(r"\.model\s+(\S+)\s+([a-z]\w*)\s*(.*)", line, re.IGNORECASE)
    if not m or not _NAME.fullmatch(m[1]):
        return "", "it is not a .model line Arc can read"
    known = _MODELS.get(m[2].lower())
    if known is None:
        return "", f"Arc does not run models of type {m[2][:20]}"
    body = re.sub(r"[(),]", " ", m[3])
    channel = ""
    if m[2].lower() == "vdmos" and (said := re.match(r"\s*(nchan|pchan)\b", body, re.IGNORECASE)):
        channel, body = said[1].upper(), body[said.end() :]
    if _PAIR.sub(" ", body).strip():
        return "", "every setting of a model must be name=number"
    kept = []
    for key, value in _PAIR.findall(body):
        if key.lower() in _RATINGS:
            continue
        if key.lower() not in known or parse_value(value) is None:
            return "", f"Arc does not know the model setting {key[:20]}={value[:20]}"
        kept.append(f"{key}={value}")
    kept = [channel, *kept] if channel else kept
    return f".model {m[1]} {m[2]}" + (f"({' '.join(kept)})" if kept else ""), ""


def _options(line: str) -> str:
    body = line.split(None, 1)[1] if " " in line or "\t" in line else ""
    names = [k for k, _ in _PAIR.findall(body)] + _PAIR.sub(" ", body).split()
    values = [v for _, v in _PAIR.findall(body)]
    bad = [n for n in names if n.lower() not in _OPTIONS] + [
        v for v in values if parse_value(v) is None and v.lower() not in {"gear", "trap", "trapezoidal"}
    ]
    return f"Arc does not use the option {bad[0][:20]}" if bad else ""


def clean_deck(cir: str) -> str:
    """The netlist Arc runs: comments gone, long lines joined, and only what a circuit needs.

    Everything that searches a netlist (which analysis, which node) must search this text, so that a
    comment can never change the answer.
    """
    out: list[str] = []
    for number, line in _statements(cir):
        word = line.split()[0].lower()
        why = ""
        if word in _LEFT_OUT:
            continue
        if word == ".end":  # nothing after it is part of the circuit
            out.append(word)
            break
        odd = _ODD.search(line)
        if word.startswith(".") and word not in _CARDS:
            why = f"Arc does not use {word[:20]} lines"
        elif not word.startswith(".") and (not _ELEMENT.fullmatch(word) or word in _COMMANDS):
            why = f"{word[:20]!r} is not a part Arc can run"
        elif odd:
            why = f"Arc cannot read {odd[0]!r} here"
        elif "//" in line or re.search(r"file\w*\s*=", line, re.IGNORECASE):
            why = "a circuit may not name a file"
        elif word == ".model":
            line, why = _model(line)
        elif word in {".option", ".options"}:
            why = _options(line)
        if why:
            shown = cir.splitlines()[number - 1].strip()[:60]
            raise SpiceInputError(f"Line {number} of the netlist cannot be used: {shown!r}. {why[:1].upper()}{why[1:]}.")
        out.append(line)
    return "\n".join(out) + "\n"
