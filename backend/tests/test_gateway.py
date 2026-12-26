"""The gateway must not turn a transient upstream failure into a blank panel."""
import asyncio
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException

from backend import main as gateway


class _Cache:
    def __init__(self):
        self.store = {}

    async def get(self, key):
        return self.store.get(key)

    async def set(self, key, value, ttl=None):
        self.store[key] = value


class _Client:
    def __init__(self, outcomes):
        self.outcomes = list(outcomes)
        self.calls = 0

    async def get(self, url, params=None):
        self.calls += 1
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    async def post(self, url, params=None, json=None):
        return await self.get(url, params)


def _response(status, payload=None):
    return httpx.Response(status, json=payload if payload is not None else {},
                          request=httpx.Request("GET", "https://example.test"))


def _request(client):
    return SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(http=client, cache=_Cache())))


@pytest.fixture(autouse=True)
def _no_backoff(monkeypatch):
    async def instant(_delay):
        return None
    monkeypatch.setattr(gateway.asyncio, "sleep", instant)


def test_get_json_retries_transient_upstream_failure():
    client = _Client([_response(429), _response(200, {"ok": True})])
    data = asyncio.run(gateway.get_json(_request(client),
                                        "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi"))
    assert data == {"ok": True}
    assert client.calls == 2


def test_get_json_surfaces_persistent_failure_as_502():
    client = _Client([_response(503), _response(503), _response(503)])
    with pytest.raises(HTTPException) as exc:
        asyncio.run(gateway.get_json(_request(client), "https://rest.uniprot.org/uniprotkb/x.json"))
    assert exc.value.status_code == 502


def test_get_json_passes_ncbi_api_key_when_configured(monkeypatch):
    monkeypatch.setenv("NCBI_API_KEY", "key-from-env")
    seen = {}

    class _Recorder(_Client):
        async def get(self, url, params=None):
            seen.update(params or {})
            return _response(200, {"ok": True})

    asyncio.run(gateway.get_json(_request(_Recorder([])),
                                 "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi",
                                 params={"db": "pubmed"}))
    assert seen.get("api_key") == "key-from-env"
