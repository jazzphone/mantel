"""Shared fixture for the P3.1 account tests: a full Mantel app on a temp database and secrets folder,
fictional users, a fake clock, cheap Argon2 parameters, and every upstream HA path poisoned."""
from dataclasses import dataclass

import pytest
from aiohttp.test_utils import TestClient, TestServer
from argon2 import PasswordHasher

PASSWORD = "correct horse battery staple"


@dataclass
class Mantel:
    app: object
    client: TestClient
    store: object
    now: list
    origin: str

    def cookie(self, name):
        jar = self.client.session.cookie_jar.filter_cookies(self.client.make_url("/"))
        return jar[name].value if name in jar else None

    def headers(self, csrf=True, tunnel=False, **extra):
        h = dict(extra)
        if csrf and self.cookie("mantel_csrf"):
            h["X-CSRF-Token"] = self.cookie("mantel_csrf")
        if tunnel:
            h["X-Mantel-Door"] = "tunnel"
        return h

    async def post(self, path, body=None, *, csrf=True, tunnel=False, headers=None):
        return await self.client.post(path, json={} if body is None else body,
                                      headers=self.headers(csrf, tunnel, **(headers or {})))

    async def get(self, path, *, tunnel=False):
        return await self.client.get(path, headers=self.headers(False, tunnel))

    async def user(self, username, role, password=PASSWORD, name=None):
        return await self.app["accounts"].create_user(username, name or username.title(), role, password)

    async def sign_in(self, username, password=PASSWORD, tunnel=False):
        r = await self.post("/api/auth/password", {"username": username, "password": password}, csrf=False, tunnel=tunnel)
        return r, await r.json()

    def set_cookies(self, **cookies):
        """Replace cookies as the server would have set them (same host), not as extra shared ones."""
        self.client.session.cookie_jar.update_cookies(cookies, response_url=self.client.make_url("/"))

    def forget_cookies(self):
        self.client.session.cookie_jar.clear()


@pytest.fixture(autouse=True)
def no_house_on_the_network(monkeypatch):
    """No test reaches a real house. Config's default HA address is homeassistant.local, which mDNS finds on
    the developer's own network: a test that fetched a camera still sent the real Home Assistant a fictional
    token, and it logged a failed login (an IP ban waiting to happen). A .local name never resolves here."""
    import socket
    real = socket.getaddrinfo

    def getaddrinfo(host, *args, **kwargs):
        name = host.decode() if isinstance(host, bytes) else str(host or "")
        if name.rstrip(".").lower().endswith(".local"):
            raise socket.gaierror(socket.EAI_NONAME, f"tests never resolve {name} (a real house's name)")
        return real(host, *args, **kwargs)

    monkeypatch.setattr(socket, "getaddrinfo", getaddrinfo)


@pytest.fixture
async def mantel(tmp_path, monkeypatch):
    from mantel_server.config import Config
    from mantel_server.ha.ha_client import HaClient
    from mantel_server.ha.readproxy import ReadProxy
    from mantel_server.server import build_app
    from mantel_server.storage.store import Store

    async def forbidden(*args, **kwargs):
        pytest.fail("account tests attempted upstream access")

    monkeypatch.setattr(HaClient, "run", forbidden)
    monkeypatch.setattr(HaClient, "_send", forbidden)
    monkeypatch.setattr(ReadProxy, "request", forbidden)
    cfg = Config(data_dir=tmp_path / "data", secrets_dir=tmp_path / "secrets", port=0)
    store = Store(cfg.data_dir / "mantel.db")
    now = [1_000_000.0]
    app = build_app(cfg, "unused-fictional-token", store=store, connect_ha=False, clock=lambda: now[0])
    app["accounts"].hasher = PasswordHasher(time_cost=1, memory_cost=8, parallelism=1)
    from mantel_server.route_table import witness
    streamed = witness(app)               # a route that streams must say so (route_table.py R5)
    async with TestClient(TestServer(app)) as client:
        origin = str(client.make_url("")).rstrip("/")
        client.session.headers["Origin"] = origin
        yield Mantel(app, client, store, now, origin)
    store.db.close()
    assert not streamed, "routes that stream and say stream='none':\n" + "\n".join(sorted(set(streamed)))


@pytest.fixture
def image_threads(monkeypatch):
    """Picture work in a worker THREAD of this process, as when no worker process can run (imaging.py): for tests
    that replace ``photos.process``, ``faces.Detector`` and the like here, which a worker process would never see."""
    from mantel_server.cameras import imaging
    imaging.reset()
    monkeypatch.setattr(imaging, "PROCESSES", False)
    yield
    imaging.reset()

# NO TEST TAKES A MINUTE (2026-11-15, the owner: "it takes 15-20min for these checks"). Two tests had been waiting, not
# working, in every run of the suite: one 75 s on a timer its script never needed (jsc ends only when every timer
# has), one 30 s on a stand-in server closing under an open socket. Nothing said so: they passed. The slowest real test
# is under 20 s alone, so one that takes a minute is waiting on something, and fails saying so. (The timing budgets,
# `-m perf`, have their own.)
SLOW_TEST_S = 60


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    report = outcome.get_result()
    if report.when == "call" and report.passed and call.duration > SLOW_TEST_S and not item.get_closest_marker("perf"):
        report.outcome = "failed"
        report.longrepr = (f"{item.nodeid} passed but took {call.duration:.0f} s (tests/conftest.py SLOW_TEST_S, "
                           f"{SLOW_TEST_S} s): it is waiting on something -- a timer, a socket, a sleep. Find the wait "
                           "(pytest --durations=10), or cut the test into parts.")
