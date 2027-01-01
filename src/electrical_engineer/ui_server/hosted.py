"""Arc on a web address: one server, and a private folder for every visitor.

``electrical-engineer ui`` is for one person on their own computer. This module puts the same app
behind a public name. Each browser gets a random cookie, and everything it saves (runs, studio
sessions, lesson progress) goes in the folder named after that cookie, so students never see each
other's work. There are no accounts: a browser that loses its cookie starts again.

Run it with ``python -m electrical_engineer.ui_server.hosted``. See docs/HOSTING.md.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import secrets
import shutil
import time
from collections import OrderedDict, deque
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse, PlainTextResponse

from electrical_engineer.circuit import import_run
from electrical_engineer.engines import spice_runner
from electrical_engineer.paths import install_root
from electrical_engineer.runner.runs import VISITOR_ROOT
from electrical_engineer.ui_server.app import create_app
from electrical_engineer.ui_server.bhawans import Board, check, ranked
from electrical_engineer.ui_server.shared_store import SharedStore, from_env

_LOG = logging.getLogger(__name__)

COOKIE = "arc_visitor"
_ID = re.compile(r"[0-9a-f]{32}")
_BODY_MAX = 2 * 1024 * 1024
_APPS_KEPT = 128  # each takes about 1.4 MB
# Changes are where the solving happens. They share 40 threads with every page that only reads,
# so they get fewer than that in all, and one browser gets very few.
_AT_ONCE = 24
_AT_ONCE_EACH = 2
_WAITING_EACH = 8
_WAIT_S = 10.0
_SIMULATION_S = 15
_SHARED_FOLDERS = ("knowledge", "eval")  # read by the app, looked for beside the saved work
_NOT_ONLINE = ("/api/rag/upload", "/api/rag/tag", "/api/runs/samples")
_SAVES = ("/diagram", "/graph", "/state")  # a PUT to one of these only saves, so it never waits


class Window:
    """At most ``limit`` events per key in ``seconds``."""

    def __init__(self, limit: int, seconds: float) -> None:
        self.limit, self.seconds = limit, seconds
        self._seen: dict[str, deque[float]] = {}

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        if len(self._seen) > 20_000:
            self._seen = {k: q for k, q in self._seen.items() if q and now - q[-1] < self.seconds}
        q = self._seen.setdefault(key, deque())
        while q and now - q[0] >= self.seconds:
            q.popleft()
        if len(q) >= self.limit:
            return False
        q.append(now)
        return True


class Turns:
    """Who may solve now. A browser waits its own turn first, so it holds no shared place meanwhile."""

    def __init__(self, total: int, each: int, waiting: int, wait_s: float) -> None:
        self.each, self.waiting, self.wait_s = each, waiting, wait_s
        self._all = asyncio.Semaphore(total)
        self._theirs: dict[str, tuple[asyncio.Semaphore, int]] = {}

    @asynccontextmanager
    async def turn(self, visitor: str):
        """Yields False when the wait would be too long."""
        mine, count = self._theirs.get(visitor) or (asyncio.Semaphore(self.each), 0)
        if count >= self.waiting:
            yield False
            return
        self._theirs[visitor] = (mine, count + 1)
        taken: list[asyncio.Semaphore] = []
        try:
            try:
                async with asyncio.timeout(self.wait_s):
                    for gate in (mine, self._all):
                        await gate.acquire()
                        taken.append(gate)
            except TimeoutError:
                pass
            yield len(taken) == 2
        finally:
            for gate in taken:
                gate.release()
            mine, count = self._theirs[visitor]
            if count <= 1:
                del self._theirs[visitor]
            else:
                self._theirs[visitor] = (mine, count - 1)


def _folder_size(folder: Path) -> int:
    total = 0
    for base, _dirs, files in os.walk(folder):  # does not follow the links to the shared folders
        for name in files:
            try:
                total += os.lstat(os.path.join(base, name)).st_size
            except OSError:
                continue
    return total


class Hosted:
    """The ASGI app: checks the request, picks the visitor's folder, and hands it to their app."""

    def __init__(
        self,
        data: Path,
        hosts: frozenset[str],
        *,
        keep_days: int = 60,
        quota_mb: int = 25,
        writes_per_minute: int = 300,
        new_visitors_per_hour: int = 600,
        store: SharedStore | None = None,
    ) -> None:
        self.visitors = data.resolve() / "visitors"
        self.visitors.mkdir(parents=True, exist_ok=True)
        self.hosts = hosts
        self.store = store
        self.keep_seconds = keep_days * 86400
        self.quota = quota_mb * 1024 * 1024
        # A whole campus can share one address, so writes are counted for each browser, and only
        # the making of new folders is counted for each address.
        self.writes = Window(writes_per_minute, 60)
        self.arrivals = Window(new_visitors_per_hour, 3600)
        self.turns = Turns(_AT_ONCE, _AT_ONCE_EACH, _WAITING_EACH, _WAIT_S)
        self.board = Board(data.resolve() / "bhawans.json")
        self.fixes = Window(1, 30)  # one browser does not fix the motor twice in half a minute
        self.fixes_from = Window(600, 3600)
        self._apps: OrderedDict[str, object] = OrderedDict()
        self._sizes: dict[str, tuple[float, int]] = {}
        self._shared = create_app(self._make_folder(data.resolve() / "shared"), hosts=hosts)

    def _make_folder(self, folder: Path) -> Path:
        (folder / ".electrical-engineer").mkdir(parents=True, exist_ok=True)  # marks a project root
        for name in _SHARED_FOLDERS:
            source, link = install_root() / name, folder / name
            if source.is_dir() and not link.exists():
                try:
                    link.symlink_to(source, target_is_directory=True)
                except FileExistsError:
                    pass
        return folder

    def _app_for(self, visitor: str, folder: Path):
        app = self._apps.get(visitor)
        if app is None:
            app = self._apps[visitor] = create_app(folder, hosts=self.hosts)
            while len(self._apps) > _APPS_KEPT:
                self._apps.popitem(last=False)
        self._apps.move_to_end(visitor)
        return app

    def _full(self, visitor: str, folder: Path) -> bool:
        checked, size = self._sizes.get(visitor, (0.0, 0))
        if time.monotonic() - checked > 30:
            size = _folder_size(folder)
            self._sizes[visitor] = (time.monotonic(), size)
        return size > self.quota

    def remove_old(self) -> int:
        """Delete folders nobody has used for ``keep_days``."""
        removed = 0
        for folder in list(self.visitors.iterdir()):
            try:
                idle = time.time() - folder.stat().st_mtime
            except OSError:
                continue
            if idle > self.keep_seconds:
                shutil.rmtree(folder, ignore_errors=True)
                self._apps.pop(folder.name, None)
                self._sizes.pop(folder.name, None)
                if self.store:
                    self.store.forget(folder.name)
                removed += 1
        return removed

    async def _clean_up(self) -> None:
        while True:
            try:
                await asyncio.to_thread(self.remove_old)
            except OSError:
                _LOG.warning("could not remove old visitor folders", exc_info=True)
            await asyncio.sleep(3600)

    async def _lifespan(self, receive, send) -> None:
        from concurrent.futures import ThreadPoolExecutor

        task = None
        while True:
            message = await receive()
            if message["type"] == "lifespan.startup":
                # Every open studio page waits on a thread of this pool; the default is very small.
                asyncio.get_running_loop().set_default_executor(ThreadPoolExecutor(max_workers=512))
                task = asyncio.create_task(self._clean_up())
                warm = asyncio.get_running_loop().run_in_executor(None, _load_solvers)
                await send({"type": "lifespan.startup.complete"})
            elif message["type"] == "lifespan.shutdown":
                if task:
                    task.cancel()
                    await warm
                await send({"type": "lifespan.shutdown.complete"})
                return

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] == "lifespan":
            await self._lifespan(receive, send)
            return
        if scope["type"] != "http":
            return
        path, method = scope["path"], scope["method"]
        headers = Headers(scope=scope)
        if path == "/healthz":  # the platform's own check, which calls by an internal name
            await PlainTextResponse("ok")(scope, receive, send)
            return
        https = headers.get("x-forwarded-proto", scope.get("scheme", "")).split(",")[-1].strip() == "https"
        send = _secure(send, https)

        writing = method not in ("GET", "HEAD", "OPTIONS")
        refusal = None
        size = headers.get("content-length", "")
        if path.startswith(_NOT_ONLINE):
            refusal = (403, "This works only in Arc on your own computer.")
        elif writing and (not size.isdecimal() and "transfer-encoding" in headers or int(size or 0) > _BODY_MAX):
            refusal = (413, "This is too large for the online version.")
        if refusal:
            await JSONResponse({"error": refusal[1]}, status_code=refusal[0])(scope, receive, send)
            return

        if path == "/api/bhawans" and headers.get("host", "").lower() in self.hosts:
            await self._bhawans(headers, https, scope, receive, send)
            return

        # Pages, scripts and pictures are the same for everyone.
        if not path.startswith("/api/") and path != "/":
            await self._shared(scope, receive, send)
            return
        if path == "/api/health" or headers.get("host", "").lower() not in self.hosts:
            await self._shared(scope, receive, send)  # which also refuses a wrong name
            return

        visitor = _cookie(headers)
        known = bool(visitor) and (self.visitors / visitor).is_dir()
        if visitor and not known and self.store:  # back again, on a fresh copy of the server
            known = await self.store.holds(visitor)
        if not known:
            address = _address(headers, scope)
            if not self.arrivals.allow(address):
                await JSONResponse({"error": "Too many new visitors from this network. Try again soon."}, status_code=429)(
                    scope, receive, send
                )
                return
            visitor = visitor or secrets.token_hex(16)
        folder = self._make_folder(self.visitors / visitor)
        os.utime(folder)
        if self.store:
            if await self.store.pull(visitor, folder):
                send = _with_push(send, self.store, visitor, folder)
            elif writing:  # saving now could overwrite newer work that could not be read
                await JSONResponse(
                    {"error": "Arc cannot reach your saved work. Try again in a moment."},
                    status_code=503,
                    headers={"Retry-After": "5"},
                )(scope, receive, send)
                return
        if writing and not self.writes.allow(visitor):
            await JSONResponse({"error": "Slow down a little, then try again."}, status_code=429)(scope, receive, send)
            return
        # Deleting stays possible, so a full folder can be emptied.
        if writing and method != "DELETE" and self._full(visitor, folder):
            await JSONResponse({"error": "Your online workspace is full."}, status_code=413)(scope, receive, send)
            return
        if not known or path == "/":
            send = _with_cookie(send, visitor, self.keep_seconds, https)

        if not writing or (method == "PUT" and path.endswith(_SAVES)):
            await self._serve(visitor, folder, scope, receive, send)
            return
        async with self.turns.turn(visitor) as mine:
            if mine:
                await self._serve(visitor, folder, scope, receive, send)
            else:
                busy = JSONResponse({"error": "Arc is busy. Try again in a moment."}, status_code=503, headers={"Retry-After": "5"})
                await busy(scope, receive, send)

    async def _bhawans(self, headers: Headers, https: bool, scope, receive, send) -> None:
        """The one thing visitors share. GET reads the board; POST counts a fix."""
        method, visitor = scope["method"], _cookie(headers)
        if not visitor:  # so that repeats can be told apart from a neighbour on the same network
            send = _with_cookie(send, secrets.token_hex(16), self.keep_seconds, https)
        refusal = None
        if method == "POST":
            origin = headers.get("origin", "")
            address = _address(headers, scope)
            if origin and origin.partition("://")[2].lower() not in self.hosts:
                refusal = (403, "origin not allowed")
            elif not (self.fixes.allow(visitor or address) and self.fixes_from.allow(address)):
                refusal = (429, "That was counted a moment ago. Try again soon.")
            else:
                try:
                    body = json.loads(await _read(receive, 1024))
                    if self.store:
                        check(body.get("bhawan"), body.get("seconds"))
                        await self.store.count_fix(body["bhawan"], body["seconds"])
                    else:
                        self.board.add(body.get("bhawan"), body.get("seconds"))
                except (ValueError, AttributeError) as exc:
                    refusal = (400, str(exc))
                except httpx.HTTPError:
                    _LOG.warning("could not count a fix", exc_info=True)
                    refusal = (503, "The board is not answering. Try again soon.")
        elif method != "GET":
            refusal = (405, "method not allowed")
        if refusal:
            await JSONResponse({"error": refusal[1]}, status_code=refusal[0])(scope, receive, send)
            return
        try:
            table = ranked(await self.store.board_rows()) if self.store else self.board.table()
        except httpx.HTTPError:
            _LOG.warning("could not read the board", exc_info=True)
            await JSONResponse({"error": "The board is not answering."}, status_code=503)(scope, receive, send)
            return
        await JSONResponse(table, headers={"Cache-Control": "no-store"})(scope, receive, send)

    async def _serve(self, visitor: str, folder: Path, scope, receive, send) -> None:
        token = VISITOR_ROOT.set(folder)
        try:
            await self._app_for(visitor, folder)(scope, receive, send)
        finally:
            VISITOR_ROOT.reset(token)


def _load_solvers() -> None:
    """The slow libraries, loaded before the first student needs them."""
    import control  # noqa: F401
    import matplotlib.pyplot  # noqa: F401
    import scipy.integrate
    import scipy.signal  # noqa: F401


def shorten_simulations() -> None:
    import_run.TIMEOUT_S = spice_runner.TIMEOUT_S = _SIMULATION_S


def _address(headers: Headers, scope) -> str:
    forwarded = headers.get("x-forwarded-for", "").split(",")[-1].strip()
    return forwarded or (scope.get("client") or ("unknown",))[0]


async def _read(receive, limit: int) -> bytes:
    """A small request body. Raises ValueError once it passes ``limit`` bytes."""
    data = b""
    while True:
        message = await receive()
        data += message.get("body") or b""
        if len(data) > limit:
            raise ValueError("This is too large.")
        if not message.get("more_body"):
            return data


def _cookie(headers: Headers) -> str:
    for part in headers.get("cookie", "").split(";"):
        name, _, value = part.strip().partition("=")
        if name == COOKIE and _ID.fullmatch(value):
            return value
    return ""


def _with_cookie(send, visitor: str, max_age: int, https: bool):
    secure = "; Secure" if https else ""

    async def wrapped(message) -> None:
        if message["type"] == "http.response.start":
            MutableHeaders(scope=message).append(
                "set-cookie", f"{COOKIE}={visitor}; Path=/; Max-Age={max_age}; HttpOnly; SameSite=Lax{secure}"
            )
        await send(message)

    return wrapped


def _with_push(send, store: SharedStore, visitor: str, folder: Path):
    """Save to the store before the answer ends, so the next request finds it on any copy."""

    async def wrapped(message) -> None:
        if message["type"] == "http.response.body" and not message.get("more_body"):
            await store.push(visitor, folder)
        await send(message)

    return wrapped


def _secure(send, https: bool):
    async def wrapped(message) -> None:
        if message["type"] == "http.response.start":
            headers = MutableHeaders(scope=message)
            headers["X-Content-Type-Options"] = "nosniff"
            headers["X-Frame-Options"] = "SAMEORIGIN"
            headers["Referrer-Policy"] = "same-origin"
            if https:
                headers["Strict-Transport-Security"] = "max-age=31536000"
        await send(message)

    return wrapped


def allowed_hosts(env: dict[str, str]) -> frozenset[str]:
    """``ARC_HOSTS`` (comma separated), or the name the hosting platform gives the service."""
    named = env.get("ARC_HOSTS") or env.get("RENDER_EXTERNAL_HOSTNAME") or env.get("RAILWAY_PUBLIC_DOMAIN")
    if not named and env.get("FLY_APP_NAME"):
        named = f"{env['FLY_APP_NAME']}.fly.dev"
    return frozenset(h.strip().lower() for h in (named or "").split(",") if h.strip())


def main() -> None:
    import uvicorn

    hosts = allowed_hosts(dict(os.environ))
    if not hosts:
        raise SystemExit("Set ARC_HOSTS to the web address students will use, for example arc.example.org")
    os.environ["EE_NO_SEED"] = "1"  # no sample runs in every new visitor's folder
    shorten_simulations()
    app = Hosted(
        Path(os.environ.get("ARC_DATA", "arc-data")),
        hosts,
        keep_days=int(os.environ.get("ARC_KEEP_DAYS", "60")),
        quota_mb=int(os.environ.get("ARC_QUOTA_MB", "25")),
        store=from_env(dict(os.environ)),
    )
    # One process: studio pages are told about changes through memory.
    # This computer only, unless the deployment says otherwise (the Dockerfile does).
    uvicorn.run(app, host=os.environ.get("ARC_BIND", "127.0.0.1"), port=int(os.environ.get("PORT", "8080")), log_level="info", access_log=False)


if __name__ == "__main__":
    main()
