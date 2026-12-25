"""Kernel stdio NDJSON client for MATLAB MCP Server. Host never lists these tools."""

from __future__ import annotations

import json
import os
import queue
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Any

from electrical_engineer.programs import find_program

PROTOCOL = "2024-11-05"
DEFAULT_TIMEOUT = 120.0


class MatlabMissing(Exception):
    """Binary absent or not executable."""


class MatlabMcpError(Exception):
    """Spawn, protocol, or tool call failed. Callers fail closed."""


def matlab_bin() -> str | None:
    env = os.environ.get("EE_MATLAB_MCP_BIN")
    if env:
        path = Path(env)
        # A full path is used as given; a plain name is looked up on PATH.
        return str(path) if path.is_absolute() and path.is_file() else find_program(env)
    return find_program("matlab-mcp-server")


def timeout_s() -> float:
    raw = os.environ.get("EE_MATLAB_MCP_TIMEOUT")
    if not raw:
        return DEFAULT_TIMEOUT
    return float(raw)


def spawn_cmd(run_dir: str | None = None) -> list[str]:
    binary = matlab_bin()
    if not binary:
        raise MatlabMissing("matlab-mcp-server not available")
    cmd = [
        binary,
        "--matlab-session-mode=new",
        "--matlab-display-mode=nodesktop",
        "--disable-telemetry=true",
    ]
    root = os.environ.get("MW_MCP_SERVER_MATLAB_ROOT")
    if root:
        cmd.append(f"--matlab-root={root}")
    if run_dir:
        cmd.append(f"--initial-working-folder={os.path.abspath(run_dir)}")
    ext = simulink_extension()
    if ext:
        cmd.append(f"--extension-file={ext}")
    if binary.endswith(".py"):
        # ponytail: CI stub is a Python file; real binary is a Go executable
        cmd.insert(0, sys.executable)
    return cmd


def simulink_extension() -> str | None:
    raw = os.environ.get("EE_SIMULINK_TOOLS_JSON") or os.environ.get(
        "MW_MCP_SERVER_EXTENSION_FILE"
    )
    if not raw:
        return None
    # A list of files, separated the way this system separates paths (";" on Windows, where "C:" is a drive).
    for path in (raw.strip(), raw.split(os.pathsep)[0].strip()):
        if path and Path(path).is_file():
            return os.path.abspath(path)
    return None


def _reader(proc: subprocess.Popen[str]) -> queue.Queue[str]:
    """Read stdout on a thread. Windows cannot wait on a pipe with a time limit, a queue can everywhere."""
    lines: queue.Queue[str] = queue.Queue()

    def pump() -> None:
        assert proc.stdout is not None
        try:
            for line in proc.stdout:
                lines.put(line)
        except ValueError:
            pass  # closed while we were reading
        lines.put("")

    threading.Thread(target=pump, daemon=True).start()
    return lines


def _reply(lines: queue.Queue[str], request_id: int, timeout: float) -> dict[str, Any]:
    """The answer to ``request_id``. Log messages the server sends in between are skipped."""
    deadline = time.monotonic() + timeout
    while True:
        try:
            line = lines.get(timeout=max(0.0, deadline - time.monotonic()))
        except queue.Empty:
            raise MatlabMcpError("MATLAB MCP timeout") from None
        if not line:
            raise MatlabMcpError("MATLAB MCP closed stdout")
        try:
            msg = json.loads(line)
        except json.JSONDecodeError as exc:
            raise MatlabMcpError(f"MATLAB MCP non-JSON: {line[:200]}") from exc
        if msg.get("error"):
            raise MatlabMcpError(str(msg["error"]))
        if msg.get("id") == request_id:
            return msg


def _send(proc: subprocess.Popen[str], payload: dict[str, Any]) -> None:
    assert proc.stdin is not None
    proc.stdin.write(json.dumps(payload) + "\n")
    proc.stdin.flush()


def call_tool(
    name: str,
    arguments: dict[str, Any],
    *,
    run_dir: str | None = None,
    timeout: float | None = None,
) -> dict[str, Any]:
    cmd = spawn_cmd(run_dir)
    limit = timeout if timeout is not None else timeout_s()
    try:
        proc = subprocess.Popen(
            cmd,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,  # an unread pipe fills up and freezes the server
            text=True,
            encoding="utf-8",
            # The server starts in its own folder.
            cwd=Path(cmd[0]).parent,
        )
    except OSError as exc:
        raise MatlabMissing(str(exc)) from exc
    lines = _reader(proc)
    try:
        _send(
            proc,
            {
                "jsonrpc": "2.0",
                "id": 1,
                "method": "initialize",
                "params": {
                    "protocolVersion": PROTOCOL,
                    "capabilities": {},
                    "clientInfo": {"name": "electrical-engineer", "version": "0.1.0"},
                },
            },
        )
        init = _reply(lines, 1, limit)
        if "result" not in init:
            raise MatlabMcpError("initialize failed")
        _send(
            proc,
            {"jsonrpc": "2.0", "method": "notifications/initialized", "params": {}},
        )
        _send(
            proc,
            {
                "jsonrpc": "2.0",
                "id": 2,
                "method": "tools/call",
                "params": {"name": name, "arguments": arguments},
            },
        )
        reply = _reply(lines, 2, limit)
        result = reply.get("result")
        if not isinstance(result, dict):
            raise MatlabMcpError("tools/call missing result")
        return result
    except MatlabMissing:
        raise
    except MatlabMcpError:
        raise
    except Exception as exc:
        raise MatlabMcpError(str(exc)) from exc
    finally:
        if proc.stdin:
            proc.stdin.close()
        try:
            proc.wait(timeout=min(5.0, limit))
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()


def evaluate_code(code: str, project_path: str, *, timeout: float | None = None) -> dict[str, Any]:
    return call_tool(
        "evaluate_matlab_code",
        {"code": code, "project_path": str(Path(project_path).resolve())},
        run_dir=project_path,
        timeout=timeout,
    )


def run_file(script_path: str, *, timeout: float | None = None) -> dict[str, Any]:
    path = Path(script_path).resolve()
    return call_tool(
        "run_matlab_file",
        {"script_path": str(path)},
        run_dir=str(path.parent),
        timeout=timeout,
    )


def result_text(result: dict[str, Any]) -> str:
    chunks: list[str] = []
    for item in result.get("content") or []:
        if isinstance(item, dict) and item.get("type") == "text":
            chunks.append(str(item.get("text") or ""))
    return "\n".join(chunks).strip()
