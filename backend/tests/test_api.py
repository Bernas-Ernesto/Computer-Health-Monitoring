"""API tests. These hit the real psutil collectors on the machine running them."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.config import config
from app.main import app
from app.schemas.settings import AppSettings, Thresholds
from app.services.health import classify

LOCAL = ("127.0.0.1", 50000)


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "reports_dir", tmp_path / "reports")
    monkeypatch.setattr(config, "data_dir", tmp_path / "data")
    with TestClient(app, client=LOCAL) as c:
        yield c


def test_status(client):
    assert client.get("/api/status").json()["status"] == "ok"


def test_overview_has_real_metrics(client):
    data = client.get("/api/system/overview").json()
    assert 0 <= data["cpu"]["percent"] <= 100
    assert data["cpu"]["cores_logical"] >= 1
    assert data["memory"]["total"] > 0
    assert data["memory"]["used"] + data["memory"]["available"] == data["memory"]["total"]
    assert data["network"]["bytes_recv"] >= 0
    assert data["health"]["status"] in {"healthy", "warning", "critical"}
    assert data["system"]["uptime_seconds"] > 0


@pytest.mark.parametrize("path", ["cpu", "memory", "disk", "network", "info", "health", "history"])
def test_metric_endpoints(client, path):
    response = client.get(f"/api/system/{path}")
    assert response.status_code == 200


def test_info_has_no_sensitive_fields(client):
    info = client.get("/api/system/info").json()
    assert info["hostname"]
    for forbidden in ("username", "user", "ip", "mac", "addresses"):
        assert forbidden not in info


def test_history_limit_validation(client):
    assert client.get("/api/system/history?limit=0").status_code == 422


def test_settings_roundtrip_and_validation(client):
    settings = client.get("/api/settings").json()
    settings["refresh_interval"] = 5
    settings["cpu"] = {"warning": 60, "critical": 85}
    saved = client.put("/api/settings", json=settings).json()
    assert saved["refresh_interval"] == 5
    assert saved["cpu"]["warning"] == 60

    bad = {**settings, "cpu": {"warning": 95, "critical": 80}}
    assert client.put("/api/settings", json=bad).status_code == 422
    assert client.put("/api/settings", json={**settings, "refresh_interval": 0.1}).status_code == 422
    assert client.put("/api/settings", json={**settings, "unknown": 1}).status_code == 422

    assert client.post("/api/settings/reset").json()["refresh_interval"] == 2.0


def test_report_lifecycle(client):
    created = client.post("/api/reports")
    assert created.status_code == 201
    report = created.json()
    assert report["system"]["hostname"]
    assert report["generated_at"]

    listing = client.get("/api/reports").json()
    assert listing[0]["id"] == report["id"]

    pdf = client.get(f"/api/reports/{report['id']}/download?format=pdf")
    assert pdf.status_code == 200
    assert pdf.content.startswith(b"%PDF")

    csv = client.get(f"/api/reports/{report['id']}/download?format=csv")
    assert csv.status_code == 200
    assert "Section,Metric,Value" in csv.content.decode("utf-8-sig")

    assert client.get(f"/api/reports/{report['id']}/download?format=exe").status_code == 422
    assert client.delete(f"/api/reports/{report['id']}").status_code == 204
    assert client.get(f"/api/reports/{report['id']}").status_code == 404


def test_report_id_is_validated(client):
    assert client.get("/api/reports/..%2F..%2Fsecret").status_code in (404, 422)
    assert client.get("/api/reports/not-a-report").status_code == 422


def test_remote_clients_rejected(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "reports_dir", tmp_path / "reports")
    monkeypatch.setattr(config, "data_dir", tmp_path / "data")
    with TestClient(app, client=("192.168.1.50", 50000)) as remote:
        assert remote.get("/api/status").status_code == 403


def test_websocket_streams_snapshots(client):
    with client.websocket_connect("/ws/monitor") as ws:
        hello = ws.receive_json()
        assert hello["type"] == "hello"
        assert "cpu" in hello["data"]
        ws.send_json({"type": "refresh"})
        snap = ws.receive_json()
        assert snap["type"] == "snapshot"
        assert 0 <= snap["data"]["memory"]["percent"] <= 100


def test_websocket_rejects_foreign_origin(client):
    from starlette.websockets import WebSocketDisconnect

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/monitor", headers={"origin": "https://evil.example"}) as ws:
            ws.receive_json()


def test_classify_thresholds():
    t = Thresholds(warning=70, critical=90)
    assert classify(69.9, t) == "healthy"
    assert classify(70, t) == "warning"
    assert classify(89.9, t) == "warning"
    assert classify(90, t) == "critical"
    assert AppSettings().memory.warning == 75


def test_battery_endpoint(client):
    response = client.get("/api/system/battery")
    assert response.status_code == 200
    data = response.json()
    if data is not None:  # machines without a battery return null
        if data["health_percent"] is not None:
            assert 0 < data["health_percent"] <= 100
            assert data["wear_percent"] == round(100 - data["health_percent"], 1)
            assert data["full_charge_capacity"] <= data["design_capacity"] * 1.05


def test_battery_threshold_validation(client):
    settings = client.get("/api/settings").json()
    assert settings["battery"] == {"warning": 80, "critical": 50}
    bad = {**settings, "battery": {"warning": 40, "critical": 60}}
    assert client.put("/api/settings", json=bad).status_code == 422


def test_battery_health_classification():
    from app.services.health import evaluate

    snapshot = {
        "cpu": {"percent": 10.0},
        "memory": {"percent": 10.0},
        "disk": {"partitions": []},
    }
    settings = AppSettings()
    for health_pct, expected in ((95.0, "healthy"), (62.7, "warning"), (40.0, "critical")):
        result = evaluate({**snapshot, "battery": {"health_percent": health_pct}}, settings)
        check = next(c for c in result["checks"] if c["metric"] == "battery")
        assert check["status"] == expected
        assert result["status"] == expected
    # No battery / no capacity data → no battery check at all.
    assert all(c["metric"] != "battery" for c in evaluate({**snapshot, "battery": None}, settings)["checks"])
