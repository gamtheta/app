"""Watchlist CRUD tests."""
import requests
import uuid


def _h(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def test_watchlist_requires_auth(base_url):
    r = requests.get(f"{base_url}/api/watchlist", timeout=15)
    assert r.status_code == 401


def test_watchlist_add_get_delete(base_url, new_user):
    token = new_user["token"]
    symbol = "AAPL"
    # Add
    r = requests.post(f"{base_url}/api/watchlist", headers=_h(token), json={"symbol": symbol}, timeout=15)
    assert r.status_code == 200, r.text
    item = r.json()
    assert item["symbol"] == symbol
    assert "id" in item
    assert "_id" not in item
    item_id = item["id"]

    # Get -> contains it
    r = requests.get(f"{base_url}/api/watchlist", headers=_h(token), timeout=15)
    assert r.status_code == 200
    items = r.json()
    assert any(i["symbol"] == symbol for i in items)
    assert all("_id" not in i for i in items)

    # Lowercase symbol gets uppercased
    r = requests.post(f"{base_url}/api/watchlist", headers=_h(token), json={"symbol": "msft"}, timeout=15)
    assert r.status_code == 200
    assert r.json()["symbol"] == "MSFT"

    # Delete first
    r = requests.delete(f"{base_url}/api/watchlist/{item_id}", headers=_h(token), timeout=15)
    assert r.status_code == 200
    assert r.json()["ok"] is True

    # Verify removal
    r = requests.get(f"{base_url}/api/watchlist", headers=_h(token), timeout=15)
    assert not any(i["id"] == item_id for i in r.json())


def test_watchlist_unique_per_user(base_url, new_user):
    token = new_user["token"]
    sym = f"TST{uuid.uuid4().hex[:3].upper()}"
    r1 = requests.post(f"{base_url}/api/watchlist", headers=_h(token), json={"symbol": sym}, timeout=15)
    assert r1.status_code == 200, r1.text
    # Duplicate
    r2 = requests.post(f"{base_url}/api/watchlist", headers=_h(token), json={"symbol": sym}, timeout=15)
    assert r2.status_code == 400, f"Expected 400 for duplicate symbol, got {r2.status_code}: {r2.text}"


def test_watchlist_isolation_between_users(base_url, new_user):
    # second user
    email2 = f"TEST_w2_{uuid.uuid4().hex[:8]}@options.app"
    reg = requests.post(
        f"{base_url}/api/auth/register",
        json={"email": email2, "password": "Test1234!", "name": "W2"},
        timeout=15,
    )
    assert reg.status_code == 200
    token2 = reg.json()["access_token"]

    requests.post(f"{base_url}/api/watchlist", headers=_h(new_user["token"]), json={"symbol": "TSLA"}, timeout=15)
    items2 = requests.get(f"{base_url}/api/watchlist", headers=_h(token2), timeout=15).json()
    assert all(i["symbol"] != "TSLA" or i.get("user_id") != new_user["user"]["id"] for i in items2)
    # User2 watchlist shouldn't include user1's symbol
    assert not any(i["symbol"] == "TSLA" for i in items2)
