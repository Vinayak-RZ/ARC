"""Read the ``.raw`` result files LTspice and ngspice write, in their ASCII and binary forms.

Layout: a text header (UTF-16 from newer LTspice, 8-bit otherwise) naming the variables, then either
``Values:`` with numbers as text or ``Binary:`` with one record per point. LTspice stores the first
variable as a 64-bit float and the rest as 32-bit; ngspice and LTspice's double mode use 64 bits
throughout; frequency runs store pairs of 64-bit floats.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

import numpy as np

MAX_VALUES = 20_000_000


class RawFileError(ValueError):
    pass


@dataclass
class RawPlot:
    title: str
    names: list[str]
    kinds: list[str]  # "time", "frequency", "voltage", "device_current", ...
    data: np.ndarray  # one row per point, one column per name

    def column(self, name: str) -> np.ndarray | None:
        wanted = name.replace(" ", "").lower()
        for i, have in enumerate(self.names):
            if have.lower() == wanted:
                return self.data[:, i]
        return None


def _header(text: str) -> tuple[dict[str, str], list[str], list[str]]:
    head, _, listing = text.partition("Variables:")
    if "No. Variables:" in text:  # the count line also ends in "Variables:"
        head, _, listing = text.replace("No. Variables:", "Count:", 1).partition("Variables:")
    fields = {}
    for line in head.splitlines():
        key, sep, value = line.partition(":")
        if sep:
            fields[key.strip().lower()] = value.strip()
    rows = [line.split() for line in listing.splitlines() if line.strip()]
    return fields, [r[1] for r in rows if len(r) >= 3], [r[2].lower() for r in rows if len(r) >= 3]


def _starts_plot(data: bytes) -> bool:
    return not data.strip(b"\0\r\n \t") or data.startswith((b"Title:", b"T\0i\0t\0l\0e\0:\0"))


def read_raw(data: bytes, *, partial: bool = False) -> list[RawPlot]:
    """Every plot in the file, in order. ``partial``: the program was stopped while writing the last one."""
    plots: list[RawPlot] = []
    while data.strip(b"\0\r\n \t"):
        wide = data[1:2] == b"\0"
        encoding = "utf-16-le" if wide else "latin-1"
        marks = [(m, data.find(m.encode(encoding))) for m in ("\nBinary:", "\nValues:")]
        found = sorted((at, m) for m, at in marks if at >= 0)
        if not found:
            raise RawFileError("no data section")
        at, mark = found[0]
        fields, names, kinds = _header(data[:at].decode(encoding, errors="replace"))
        try:
            n_vars, n_points = int(fields["count"]), int(fields["no. points"].split()[0])
        except (KeyError, ValueError, IndexError) as exc:
            raise RawFileError("damaged header") from exc
        if n_vars != len(names) or n_vars < 1 or n_points < 0 or n_vars * n_points > MAX_VALUES:
            raise RawFileError("damaged header")
        flags = fields.get("flags", "").lower()
        if "fastaccess" in flags or "stepped" in flags:
            raise RawFileError("this kind of result file is not supported")
        is_complex = "complex" in flags
        newline = data.find("\n".encode(encoding), at + 2)
        body = data[newline + (2 if wide else 1) :] if newline >= 0 else b""
        if partial and mark == "\nBinary:" and (n_points == 0 or len(body) < n_points * n_vars * (16 if is_complex else 8)):
            # ngspice writes 64-bit numbers and fills in the count of points only when it is done.
            n_points = min(len(body) // (n_vars * (16 if is_complex else 8)), MAX_VALUES // n_vars)
            body = body[: n_points * n_vars * (16 if is_complex else 8)]
        if mark == "\nBinary:":
            table, used = _binary(body, n_vars, n_points, is_complex)
            data = body[used:]
        else:
            table, rest = _ascii(body.decode(encoding, errors="replace"), n_vars, n_points, is_complex)
            data = rest.encode(encoding)
        if kinds[0] == "time":
            table[:, 0] = np.abs(table[:, 0])  # LTspice marks some time points with a minus sign
        plots.append(RawPlot(fields.get("plotname", ""), names, kinds, table))
    return plots


def _binary(body: bytes, n_vars: int, n_points: int, is_complex: bool) -> tuple[np.ndarray, int]:
    if is_complex:
        layouts = [np.dtype(("<c16", (n_vars,)))]
    else:
        mixed = np.dtype([("first", "<f8"), ("rest", "<f4", (n_vars - 1,))])
        layouts = [np.dtype(("<f8", (n_vars,))), mixed]
    for layout in layouts:
        used = layout.itemsize * n_points
        # The header does not say which layout it is; only the right one ends where the data ends.
        if used <= len(body) and _starts_plot(body[used : used + 64]):
            raw = np.frombuffer(body, dtype=layout, count=n_points)
            if raw.dtype.names:
                return np.column_stack([raw["first"], raw["rest"].astype(float)]), used
            return raw.reshape(n_points, n_vars).copy(), used
    raise RawFileError("the data section is cut short or in an unknown layout")


def _ascii(text: str, n_vars: int, n_points: int, is_complex: bool) -> tuple[np.ndarray, str]:
    wanted = n_points * (n_vars + 1)  # each point starts with its index
    cells: list[str] = []
    end = 0
    for m in re.finditer(r"\S+", text):
        if len(cells) == wanted:
            break
        cells.append(m[0])
        end = m.end()
    if len(cells) < wanted:
        raise RawFileError("the data section is cut short")
    try:
        numbers = [
            complex(*map(float, c.split(","))) if is_complex else float(c)
            for i, c in enumerate(cells)
            if i % (n_vars + 1)
        ]
    except (TypeError, ValueError) as exc:
        raise RawFileError("a value is not a number") from exc
    return np.array(numbers, dtype=complex if is_complex else float).reshape(n_points, n_vars), text[end:].lstrip()
