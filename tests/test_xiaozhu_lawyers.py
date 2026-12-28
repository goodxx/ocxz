"""Exercise the pilot API without touching a real operator profile."""
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch
import os

from fastapi import FastAPI
from fastapi.testclient import TestClient
from octop.api.routers import lawyers


def test_lawyer_workflow():
    app = FastAPI()
    app.include_router(lawyers.router, prefix="/api")
    user = SimpleNamespace(id=100)
    app.dependency_overrides[lawyers.operator] = lambda: user
    url = "/api/lawyers"
    with TemporaryDirectory() as home, patch.dict(os.environ, OCTOP_HOME=home), TestClient(app) as client:
        data = dict(name="测试甲", firm="", areas="", bio="", source="", excerpt="",
                    revision=0, verified=False, reviewed=False)
        assert client.get(url).json() == []
        assert client.post(url, json=dict(data, excerpt="未核验")).status_code == 422
        assert client.post(url, json=dict(data, verified=True)).status_code == 422
        draft = client.post(url, json=data).json()
        assert draft["revision"] == 1
        verified = dict(draft, firm="测试机构", areas="测试领域", bio="测试简介",
                        source="测试材料", excerpt="匿名内容", reviewed=True, verified=True)
        saved = client.post(url, json=verified).json()
        assert saved["revision"] == 2 and saved["verified"]
        assert client.post(url, json=verified).status_code == 409
        user.id = 101
        assert client.get(url).json() == []
        assert client.post(url, json=saved).status_code == 409
        user.id = 100
        assert client.get(url).json() == [saved]

        base = url + "/" + saved["id"] + "/services/"
        def change(action, version, channel="web"):
            return client.post(base + channel, json=dict(action=action, version=version, revision=2))
        assert change("enable", 0).status_code == 409
        assert change("apply", 0).json()[0]["state"] == "pending"
        assert change("apply", 0).status_code == 409
        assert change("enable", 1).json()[0]["state"] == "active"
        assert change("apply", 0, "card").json()[0]["state"] == "pending"
        assert change("stop", 2).json()[0]["state"] == "stopped"
        assert len(client.get(url + "/services").json()) == 4
        user.id = 101
        assert change("apply", 3).status_code == 404
        assert client.get(url + "/services").json() == []
