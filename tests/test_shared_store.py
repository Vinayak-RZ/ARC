"""Two copies of the hosted server sharing one store: what one saves, the other finds."""

import json

import httpx
import pytest
from starlette.testclient import TestClient

from electrical_engineer.ui_server.hosted import Hosted
from electrical_engineer.ui_server.shared_store import Redis, SharedStore

pytestmark = pytest.mark.usefixtures("folder_links")

HOST = "arc.test"


class FakeRedis:
    """The few commands the store uses, answered the way the Upstash REST interface does."""

    def __init__(self):
        self.data, self.down = {}, False

    def _run(self, name, key, *args):
        if name == "GET":
            return self.data.get(key)
        if name == "INCR":
            self.data[key] = str(int(self.data.get(key, 0)) + 1)
            return int(self.data[key])
        if name == "EXPIRE":
            return 1
        table = self.data.setdefault(key, {})
        if name == "HSET":
            table.update(zip(args[::2], args[1::2], strict=True))
        elif name == "HDEL":
            for field in args:
                table.pop(field, None)
        elif name == "HMGET":
            return [table.get(f) for f in args]
        elif name == "HINCRBY":
            table[args[0]] = str(int(table.get(args[0], 0)) + args[1])
        elif name == "ZADD":
            assert args[0] == "LT"
            table[args[2]] = str(min(args[1], float(table.get(args[2], args[1]))))
        elif name in ("HGETALL", "ZRANGE"):
            return [x for pair in table.items() for x in pair]
        return 1

    def handle(self, request):
        if self.down:
            return httpx.Response(500)
        body = json.loads(request.content)
        if request.url.path == "/multi-exec":
            return httpx.Response(200, json=[{"result": self._run(*c)} for c in body])
        return httpx.Response(200, json={"result": self._run(*body)})


@pytest.fixture
def redis():
    return FakeRedis()


def copy_of_server(tmp_path, name, redis):
    store = SharedStore(Redis("https://store.test", "t", transport=httpx.MockTransport(redis.handle)))
    return Hosted(tmp_path / name, frozenset({HOST}), store=store)


def browser(app, cookies=None):
    client = TestClient(app, base_url=f"http://{HOST}")
    if cookies:
        client.cookies.update(cookies)
    return client


def run_example(client):
    example = client.get("/api/examples").json()["examples"][0]["id"]
    return client.post(f"/api/examples/{example}/run", json={}).json()["run_id"]


def test_a_run_saved_on_one_copy_is_on_the_other(tmp_path, redis):
    one, two = copy_of_server(tmp_path, "one", redis), copy_of_server(tmp_path, "two", redis)
    first = browser(one)
    first.get("/")
    run_id = run_example(first)
    second = browser(two, first.cookies)
    assert second.get(f"/api/runs/{run_id}").status_code == 200

    later = run_example(second)  # and back again, with the first copy already holding older work
    assert browser(one, first.cookies).get(f"/api/runs/{later}").status_code == 200
    assert browser(two).get(f"/api/runs/{run_id}").status_code == 404  # still private


def test_pages_still_answer_when_the_store_is_down_but_nothing_is_saved(tmp_path, redis):
    app = copy_of_server(tmp_path, "one", redis)
    redis.down = True
    client = browser(app)
    assert client.get("/").status_code == 200
    example = client.get("/api/examples").json()["examples"][0]["id"]
    assert client.post(f"/api/examples/{example}/run", json={}).status_code == 503
    assert client.get("/api/bhawans").status_code == 503


def test_a_failed_read_does_not_overwrite_newer_work(tmp_path, redis):
    one, two = copy_of_server(tmp_path, "one", redis), copy_of_server(tmp_path, "two", redis)
    first = browser(one)
    first.get("/")
    old = run_example(first)
    redis.down = True  # a fresh copy cannot read, then the store comes back
    second = browser(two, first.cookies)
    second.get("/api/runs")
    redis.down = False
    new = run_example(second)
    third = browser(copy_of_server(tmp_path, "three", redis), first.cookies)
    assert third.get(f"/api/runs/{old}").status_code == 200
    assert third.get(f"/api/runs/{new}").status_code == 200


def test_the_bhawan_board_is_shared(tmp_path, redis):
    one, two = copy_of_server(tmp_path, "one", redis), copy_of_server(tmp_path, "two", redis)
    assert browser(one).post("/api/bhawans", json={"bhawan": "Rajiv Bhawan", "seconds": 40}).status_code == 200
    rows = browser(two).post("/api/bhawans", json={"bhawan": "Rajiv Bhawan", "seconds": 23}).json()["bhawans"]
    assert rows[0] == {"bhawan": "Rajiv Bhawan", "fixes": 2, "best_s": 23}
