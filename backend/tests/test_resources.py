"""Strategies, Trades, Alerts CRUD tests."""
import requests


def _h(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def _sample_legs():
    return [
        {"type": "call", "action": "buy", "strike": 150.0, "premium": 2.5, "expiration": "2026-03-20", "quantity": 1},
        {"type": "call", "action": "sell", "strike": 160.0, "premium": 1.0, "expiration": "2026-03-20", "quantity": 1},
    ]


# ---------------- Strategies ----------------
def test_strategies_requires_auth(base_url):
    r = requests.get(f"{base_url}/api/strategies", timeout=15)
    assert r.status_code == 401


def test_strategy_create_get_delete(base_url, new_user):
    token = new_user["token"]
    payload = {
        "name": "TEST Bull Call Spread",
        "symbol": "AAPL",
        "template": "bull_call_spread",
        "legs": _sample_legs(),
        "underlying_price": 155.0,
        "notes": "TEST strategy",
    }
    r = requests.post(f"{base_url}/api/strategies", headers=_h(token), json=payload, timeout=15)
    assert r.status_code == 200, r.text
    s = r.json()
    assert s["name"] == payload["name"]
    assert s["symbol"] == "AAPL"
    assert len(s["legs"]) == 2
    assert "id" in s
    assert "_id" not in s
    sid = s["id"]

    # Get by id
    r = requests.get(f"{base_url}/api/strategies/{sid}", headers=_h(token), timeout=15)
    assert r.status_code == 200
    assert r.json()["id"] == sid

    # List contains
    r = requests.get(f"{base_url}/api/strategies", headers=_h(token), timeout=15)
    assert r.status_code == 200
    assert any(x["id"] == sid for x in r.json())

    # Delete
    r = requests.delete(f"{base_url}/api/strategies/{sid}", headers=_h(token), timeout=15)
    assert r.status_code == 200

    # Verify gone -> 404
    r = requests.get(f"{base_url}/api/strategies/{sid}", headers=_h(token), timeout=15)
    assert r.status_code == 404


# ---------------- Trades ----------------
def test_trades_requires_auth(base_url):
    r = requests.get(f"{base_url}/api/trades", timeout=15)
    assert r.status_code == 401


def test_trade_full_crud(base_url, new_user):
    token = new_user["token"]
    payload = {
        "name": "TEST Trade",
        "symbol": "AAPL",
        "legs": _sample_legs(),
        "underlying_price": 155.0,
        "entry_price": 1.5,
        "current_price": 1.7,
        "status": "active",
        "pnl": 20.0,
        "notes": "TEST",
    }
    r = requests.post(f"{base_url}/api/trades", headers=_h(token), json=payload, timeout=15)
    assert r.status_code == 200, r.text
    t = r.json()
    assert "_id" not in t
    tid = t["id"]
    assert t["pnl"] == 20.0

    # Update
    upd = {**payload, "current_price": 2.0, "pnl": 50.0, "status": "closed"}
    r = requests.put(f"{base_url}/api/trades/{tid}", headers=_h(token), json=upd, timeout=15)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "closed"
    assert r.json()["pnl"] == 50.0

    # GET to verify persistence
    r = requests.get(f"{base_url}/api/trades", headers=_h(token), timeout=15)
    found = next((x for x in r.json() if x["id"] == tid), None)
    assert found is not None
    assert found["status"] == "closed"
    assert found["pnl"] == 50.0

    # Update non-existent
    r = requests.put(f"{base_url}/api/trades/nope-id", headers=_h(token), json=upd, timeout=15)
    assert r.status_code == 404

    # Delete
    r = requests.delete(f"{base_url}/api/trades/{tid}", headers=_h(token), timeout=15)
    assert r.status_code == 200
    r = requests.get(f"{base_url}/api/trades", headers=_h(token), timeout=15)
    assert not any(x["id"] == tid for x in r.json())


# ---------------- Alerts ----------------
def test_alerts_requires_auth(base_url):
    r = requests.get(f"{base_url}/api/alerts", timeout=15)
    assert r.status_code == 401


def test_alert_full_crud(base_url, new_user):
    token = new_user["token"]
    payload = {"symbol": "AAPL", "target_price": 175.5, "direction": "above", "enabled": True}
    r = requests.post(f"{base_url}/api/alerts", headers=_h(token), json=payload, timeout=15)
    assert r.status_code == 200, r.text
    a = r.json()
    assert "_id" not in a
    assert a["triggered"] is False
    aid = a["id"]

    # List
    r = requests.get(f"{base_url}/api/alerts", headers=_h(token), timeout=15)
    assert any(x["id"] == aid for x in r.json())

    # Update
    upd = {**payload, "target_price": 180.0, "direction": "below", "enabled": False}
    r = requests.put(f"{base_url}/api/alerts/{aid}", headers=_h(token), json=upd, timeout=15)
    assert r.status_code == 200
    assert r.json()["target_price"] == 180.0
    assert r.json()["direction"] == "below"
    assert r.json()["enabled"] is False

    # Update non-existent
    r = requests.put(f"{base_url}/api/alerts/nope-id", headers=_h(token), json=upd, timeout=15)
    assert r.status_code == 404

    # Delete
    r = requests.delete(f"{base_url}/api/alerts/{aid}", headers=_h(token), timeout=15)
    assert r.status_code == 200
    r = requests.get(f"{base_url}/api/alerts", headers=_h(token), timeout=15)
    assert not any(x["id"] == aid for x in r.json())
