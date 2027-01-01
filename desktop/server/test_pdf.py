#!/usr/bin/env python3
"""Write the lecture3.pdf that desktop/e2e.ps1 expects: one page with one problem on it."""

import sys
from pathlib import Path

TEXT = "BT /F1 14 Tf 40 340 Td (A 24 V source drives a 6 ohm resistor. Find the current.) Tj ET"
OBJECTS = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    (
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 500 400] /Contents 4 0 R "
        "/Resources << /Font << /F1 5 0 R >> >> >>"
    ),
    f"<< /Length {len(TEXT)} >>\nstream\n{TEXT}\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
]


def main() -> None:
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    out, at = "%PDF-1.4\n", []
    for number, body in enumerate(OBJECTS, 1):
        at.append(len(out))
        out += f"{number} 0 obj\n{body}\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(OBJECTS) + 1}\n0000000000 65535 f \n"
    out += "".join(f"{start:010d} 00000 n \n" for start in at)
    out += f"trailer\n<< /Size {len(OBJECTS) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n"
    (folder / "lecture3.pdf").write_bytes(out.encode("latin-1"))


if __name__ == "__main__":
    main()
