"""Visitors' saved work kept in Redis as well as on disk, for hosts that run several short-lived copies.

A host like Vercel starts and stops copies of the server as traffic changes, and each has its own
empty disk. With a store, the disk is only a working copy: a visitor's folder is brought up to date
before each request, and what the request changed is sent back before the answer ends.

The store is any Redis with the Upstash REST interface. Each visitor has a hash of units and a
counter that goes up on every change. A unit is one run folder, packed together because its files
repeat each other, or one other file.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import io
import logging
import lzma
import os
import shutil
import tarfile
from pathlib import Path, PurePosixPath

import httpx

_LOG = logging.getLogger(__name__)

_SKIP = (".electrical-engineer",)
_UNIT_MAX = 3 * 1024 * 1024  # packed; the store takes 10 MB in one request
_SEND_MAX = 6 * 1024 * 1024


class Redis:
    def __init__(self, url: str, token: str, *, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self._http = httpx.AsyncClient(
            base_url=url.rstrip("/"), headers={"Authorization": f"Bearer {token}"}, timeout=10, transport=transport
        )

    async def run(self, *command: object):
        reply = await self._http.post("/", json=list(command))
        reply.raise_for_status()
        return reply.json()["result"]

    async def together(self, *commands: list) -> list:
        """All the commands as one transaction."""
        reply = await self._http.post("/multi-exec", json=list(commands))
        reply.raise_for_status()
        answers = reply.json()
        if isinstance(answers, dict) or any("error" in a for a in answers):
            raise httpx.HTTPError(f"the store refused a write: {answers}")
        return [a["result"] for a in answers]


def _pairs(flat: list) -> dict[str, str]:
    return dict(zip(flat[::2], flat[1::2], strict=True))


def _units(folder: Path) -> dict[str, str]:
    """Each unit in the folder with a signature of its files' sizes and times."""
    found: dict[str, list[str]] = {}
    for base, _dirs, files in os.walk(folder):  # does not follow the links to the shared folders
        for name in files:
            path = Path(base, name)
            try:
                info = path.lstat()
            except OSError:
                continue
            parts = path.relative_to(folder).parts
            if path.is_symlink() or name in _SKIP:
                continue
            unit = "/".join(parts[:2]) if parts[0] == "runs" and len(parts) > 2 else "/".join(parts)
            found.setdefault(unit, []).append(f"{'/'.join(parts)}:{info.st_size}:{info.st_mtime_ns}")
    return {unit: hashlib.sha256("\n".join(sorted(lines)).encode()).hexdigest() for unit, lines in found.items()}


def _pack(folder: Path, unit: str) -> str:
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode="w") as tar:
        tar.add(folder / unit, arcname=unit, filter=lambda i: i if i.isfile() or i.isdir() else None)
    return base64.b64encode(lzma.compress(out.getvalue(), preset=3)).decode()


def _remove(folder: Path, unit: str) -> None:
    path = folder / unit
    if path.is_dir() and not path.is_symlink():
        shutil.rmtree(path, ignore_errors=True)
    else:
        path.unlink(missing_ok=True)


def _unpack(folder: Path, unit: str, packed: str) -> None:
    _remove(folder, unit)
    with tarfile.open(fileobj=io.BytesIO(lzma.decompress(base64.b64decode(packed))), mode="r") as tar:
        tar.extractall(folder, filter="data")


def _safe(unit: str) -> bool:
    parts = PurePosixPath(unit).parts
    return bool(parts) and not PurePosixPath(unit).is_absolute() and ".." not in parts


class _State:
    def __init__(self) -> None:
        self.lock = asyncio.Lock()
        self.version: str | None = None  # of the store, as last matched
        self.units: dict[str, str] = {}  # unit -> local signature when last matched
        self.stamps: dict[str, str] = {}  # unit -> the store's hash of it when last matched


class SharedStore:
    def __init__(self, redis: Redis, *, prefix: str = "arc", keep_days: int = 7) -> None:
        self.redis, self.prefix, self.keep_seconds = redis, prefix, keep_days * 86400
        self._states: dict[str, _State] = {}

    def _keys(self, visitor: str) -> tuple[str, str, str]:
        root = f"{self.prefix}:v:{visitor}"
        return f"{root}:n", f"{root}:units", f"{root}:stamps"

    def _state(self, visitor: str) -> _State:
        return self._states.setdefault(visitor, _State())

    def forget(self, visitor: str) -> None:
        """The local folder has been deleted."""
        self._states.pop(visitor, None)

    async def holds(self, visitor: str) -> bool:
        """Whether this visitor has saved work here already. False if the store cannot say."""
        try:
            return await self.redis.run("GET", self._keys(visitor)[0]) is not None
        except (httpx.HTTPError, ValueError):
            return False

    async def pull(self, visitor: str, folder: Path) -> bool:
        """Bring the folder up to date with changes made by other copies of the server.

        False if that failed. The folder may then be older than the store, so nothing from it
        must be pushed, or it would overwrite the newer work.
        """
        state = self._state(visitor)
        number, units, stamps = self._keys(visitor)
        async with state.lock:
            try:
                version = await self.redis.run("GET", number)
                if version is None or version == state.version:
                    return True
                remote = _pairs(await self.redis.run("HGETALL", stamps))
                wanted = [u for u, stamp in remote.items() if state.stamps.get(u) != stamp and _safe(u)]
                packed = await self.redis.run("HMGET", units, *wanted) if wanted else []
                await asyncio.to_thread(self._apply, folder, state, remote, dict(zip(wanted, packed, strict=True)))
                state.version = version
                return True
            except (httpx.HTTPError, OSError, ValueError, tarfile.TarError, lzma.LZMAError):
                _LOG.warning("could not read saved work from the store", exc_info=True)
                return False

    def _apply(self, folder: Path, state: _State, remote: dict[str, str], fetched: dict[str, str | None]) -> None:
        for unit in [u for u in state.stamps if u not in remote]:  # deleted elsewhere
            _remove(folder, unit)
            del state.stamps[unit]
            state.units.pop(unit, None)
        for unit, packed in fetched.items():
            if packed is not None:
                _unpack(folder, unit, packed)
                state.stamps[unit] = remote[unit]
        local = _units(folder)
        state.units.update({u: local[u] for u in fetched if u in local})

    async def push(self, visitor: str, folder: Path) -> None:
        """Send what has changed in the folder since it last matched the store."""
        state = self._state(visitor)
        async with state.lock:
            try:
                local = await asyncio.to_thread(_units, folder)
                gone = [u for u in state.units if u not in local]
                sent: dict[str, str] = {}
                size = 0
                for unit in [u for u, signature in local.items() if state.units.get(u) != signature]:
                    packed = await asyncio.to_thread(_pack, folder, unit)
                    if len(packed) > _UNIT_MAX:
                        _LOG.warning("too large to keep in the store: %s", unit)
                        continue
                    if size + len(packed) > _SEND_MAX:  # as many requests as it takes
                        await self._send(visitor, state, local, sent, [])
                        sent, size = {}, 0
                    sent[unit] = packed
                    size += len(packed)
                if sent or gone:
                    await self._send(visitor, state, local, sent, gone)
            except (httpx.HTTPError, OSError, ValueError, tarfile.TarError):
                _LOG.warning("could not send saved work to the store", exc_info=True)

    async def _send(self, visitor: str, state: _State, local: dict[str, str], sent: dict[str, str], gone: list[str]) -> None:
        number, units, stamps = self._keys(visitor)
        commands: list[list] = []
        new = {u: hashlib.sha256(p.encode()).hexdigest() for u, p in sent.items()}
        if sent:
            commands.append(["HSET", units, *(x for pair in sent.items() for x in pair)])
            commands.append(["HSET", stamps, *(x for pair in new.items() for x in pair)])
        if gone:
            commands += [["HDEL", units, *gone], ["HDEL", stamps, *gone]]
        commands += [["INCR", number], *(["EXPIRE", key, self.keep_seconds] for key in (number, units, stamps))]
        answers = await self.redis.together(*commands)
        version = str(answers[-4])
        # Another copy wrote in between: read everything again next time.
        state.version = version if int(version) == int(state.version or 0) + 1 else None
        state.units.update({u: local[u] for u in sent})
        state.stamps.update(new)
        for unit in gone:
            state.units.pop(unit, None)
            state.stamps.pop(unit, None)

    async def count_fix(self, bhawan: str, seconds: int) -> None:
        await self.redis.together(
            ["HINCRBY", f"{self.prefix}:board:fixes", bhawan, 1],
            ["ZADD", f"{self.prefix}:board:best", "LT", seconds, bhawan],
        )

    async def board_rows(self) -> dict[str, dict]:
        fixes = _pairs(await self.redis.run("HGETALL", f"{self.prefix}:board:fixes"))
        best = _pairs(await self.redis.run("ZRANGE", f"{self.prefix}:board:best", 0, -1, "WITHSCORES"))
        return {name: {"fixes": int(n), "best_s": int(float(best[name])) if name in best else None} for name, n in fixes.items()}


def from_env(env: dict[str, str]) -> SharedStore | None:
    url = env.get("KV_REST_API_URL") or env.get("UPSTASH_REDIS_REST_URL")
    token = env.get("KV_REST_API_TOKEN") or env.get("UPSTASH_REDIS_REST_TOKEN")
    if not url or not token:
        return None
    return SharedStore(Redis(url, token), prefix=env.get("ARC_STORE_PREFIX", "arc"), keep_days=int(env.get("ARC_STORE_DAYS", "7")))
