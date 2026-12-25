"""One place that turns a bad request body into a plain 400 instead of a server error."""

from __future__ import annotations

import json
from collections.abc import Callable

from fastapi import Request
from fastapi.responses import JSONResponse, Response
from fastapi.routing import APIRoute

from electrical_engineer.runner.runs import UnsafePathError


class JsonBodyRoute(APIRoute):
    """When a route fails on a body that is not a JSON object, say so. Other errors pass through."""

    def get_route_handler(self) -> Callable:
        original = super().get_route_handler()

        async def handler(request: Request) -> Response:
            try:
                return await original(request)
            except (ValueError, TypeError, AttributeError, RecursionError) as exc:
                # The route has read a body when the request holds one. An upload is read as a stream.
                if isinstance(exc, UnsafePathError) or not hasattr(request, "_body"):
                    raise
                message = _body_problem(await request.body(), exc)
                if message is None:
                    raise
                return JSONResponse({"ok": False, "error": message}, status_code=400)

        return handler


def _body_problem(raw: bytes, exc: Exception) -> str | None:
    try:
        data = json.loads(raw)
    except (ValueError, RecursionError):
        if isinstance(exc, (json.JSONDecodeError, UnicodeDecodeError, RecursionError)):
            return "The request body is not valid JSON."
        return None
    return None if isinstance(data, dict) else "The request body must be a JSON object."
