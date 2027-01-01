#!/usr/bin/env python3
"""Start a frozen arc-server the way the desktop shell does and use it. Standard library only.

    python desktop/server/smoke.py <arc-server> [--ngspice <folder holding ngspice>]
"""

import argparse
import json
import os
import re
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

TOKEN = "smoke-token"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("server", type=Path)
    ap.add_argument("--ngspice", type=Path)
    args = ap.parse_args()
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    env = os.environ | {"EE_UI_PORT": str(port), "EE_NO_BROWSER": "1", "ARC_DESKTOP_TOKEN": TOKEN}
    if args.ngspice:
        env["PATH"] = env["PATH"] + os.pathsep + str(args.ngspice.resolve())

    def call(path: str, body: dict | bytes | None = None):
        data, kind = body, "application/octet-stream"
        if isinstance(body, dict):
            data, kind = json.dumps(body).encode(), "application/json"
        req = urllib.request.Request(
            f"http://127.0.0.1:{port}{path}",
            data=data,
            headers={"Content-Type": kind, "X-Arc-Desktop": TOKEN},
        )
        try:
            with urllib.request.urlopen(req, timeout=120) as res:
                raw = res.read()
                return json.loads(raw) if "json" in res.headers["Content-Type"] else raw.decode()
        except urllib.error.HTTPError as exc:
            sys.exit(f"FAILED {path}: {exc.code} {exc.read()[:500]!r}")

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as home:
        log = open(Path(home) / "server.log", "w+", encoding="utf-8")  # noqa: SIM115
        server = subprocess.Popen(
            [str(args.server.resolve()), "ui"],
            cwd=home,
            env=env,
            stdin=subprocess.PIPE,
            stdout=log,
            stderr=log,
        )
        try:
            started = time.monotonic()
            while True:
                try:
                    urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=2)
                    break
                except OSError:
                    if server.poll() is not None or time.monotonic() - started > 60:
                        sys.exit("FAILED: the server did not start")
                    time.sleep(0.2)
            print(f"ok   started in {time.monotonic() - started:.1f} s")
            assert "<title>Arc</title>" in call("/") and "UI not built" not in call("/")
            assert call("/api/learn/curriculum"), "no curriculum"
            page = call("/")
            script = re.search(r'src="(/assets/[^"]+\.js)"', page).group(1)
            assets = args.server.resolve().parent.rglob("pdf.worker*.mjs")
            for path in [script, f"/assets/{next(assets).name}"]:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=30) as res:
                    # Windows can call .mjs plain text, and then no PDF opens.
                    assert "javascript" in res.headers["Content-Type"], f"{path}: {res.headers}"
            forms = call("/api/solvers")["forms"]
            for form in forms:
                if form["practice"]:
                    call(f"/api/practice/{form['id']}?seed=1")
            print(f"ok   pages, curriculum and {sum(f['practice'] for f in forms)} practice types")
            kinds = call("/api/syllabus")["kinds"]
            for kind in kinds:
                call(f"/api/syllabus/{kind}", {})
            print(f"ok   {len(kinds)} syllabus studios")
            call("/api/workspaces")
            examples = call("/api/examples")
            examples = examples["examples"] if isinstance(examples, dict) else examples
            for example in examples:
                out = call(f"/api/examples/{example['id']}/run", {})
                print(f"     example {example['id']}: {json.dumps(out)[:160]}")
            print(f"ok   {len(examples)} examples ran")
            for studio in ("control-studio", "digital-studio"):
                call(f"/api/{studio}/palette")
                call(f"/api/{studio}/sessions", {})
            call("/api/signals/state")
            print("ok   workspaces and live studios")
            if args.ngspice:
                deck = "divider\nV1 in 0 10\nR1 in out 1k\nR2 out 0 1k\n.op\n.end\n"
                out = call("/api/circuit-sandbox/import?name=divider.cir&run=true", deck.encode())
                assert out["run"].get("ok"), out["run"]
                print("ok   ngspice ran a netlist")
            server.stdin.close()
            server.wait(timeout=10)
            print("ok   the server stops when the shell goes away")
        finally:
            if server.poll() is None:
                server.kill()
                server.wait()
            log.seek(0)
            if sys.exc_info()[0]:
                print(log.read()[-4000:])
            log.close()


if __name__ == "__main__":
    main()
