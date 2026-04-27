"""
Backend tests for Price Alerts CRUD API (/api/alerts).
Scope: Only /api/alerts endpoints + auth.
"""
import os
import sys
import uuid
import json
import requests

BASE = "https://trade-suite.preview.emergentagent.com/api"

TEST_EMAIL = "testuser@options.app"
TEST_PASSWORD = "Test1234!"
TEST_NAME = "Test User"

results = []


def record(name, ok, detail=""):
    results.append((name, ok, detail))
    status = "PASS" if ok else "FAIL"
    print(f"[{status}] {name}  {detail}")


def get_token():
    # Try login with known test creds first
    r = requests.post(f"{BASE}/auth/login", json={"email": TEST_EMAIL, "password": TEST_PASSWORD}, timeout=15)
    if r.status_code == 200:
        return r.json()["access_token"]
    # Register the canonical test user
    r = requests.post(
        f"{BASE}/auth/register",
        json={"email": TEST_EMAIL, "password": TEST_PASSWORD, "name": TEST_NAME},
        timeout=15,
    )
    if r.status_code == 200:
        return r.json()["access_token"]
    # Fallback: unique user
    email = f"tester_{uuid.uuid4().hex[:8]}@options.app"
    r = requests.post(
        f"{BASE}/auth/register",
        json={"email": email, "password": TEST_PASSWORD, "name": "Fallback Tester"},
        timeout=15,
    )
    r.raise_for_status()
    return r.json()["access_token"]


def auth_headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def cleanup_all(token):
    """Delete any pre-existing alerts for a clean starting state."""
    r = requests.get(f"{BASE}/alerts", headers=auth_headers(token), timeout=15)
    if r.status_code == 200:
        for a in r.json():
            requests.delete(f"{BASE}/alerts/{a['id']}", headers=auth_headers(token), timeout=15)


def main():
    print(f"BASE = {BASE}")
    token = get_token()
    print(f"Got token: {token[:20]}...")

    cleanup_all(token)

    # 1) GET /api/alerts → 200, empty list for this user
    r = requests.get(f"{BASE}/alerts", headers=auth_headers(token), timeout=15)
    ok = r.status_code == 200 and isinstance(r.json(), list)
    record(
        "1. GET /api/alerts (empty)",
        ok and r.json() == [],
        f"status={r.status_code} body={r.text[:200]}",
    )

    # 2) POST AAPL alert
    r = requests.post(
        f"{BASE}/alerts",
        headers=auth_headers(token),
        json={"symbol": "AAPL", "target_price": 200.0, "direction": "above", "enabled": True},
        timeout=15,
    )
    ok = r.status_code in (200, 201)
    aapl = r.json() if ok else {}
    ok = (
        ok
        and aapl.get("id")
        and aapl.get("user_id")
        and aapl.get("triggered") is False
        and aapl.get("symbol") == "AAPL"
        and aapl.get("target_price") == 200.0
        and aapl.get("direction") == "above"
        and aapl.get("enabled") is True
    )
    record("2. POST AAPL alert", ok, f"status={r.status_code} body={r.text[:300]}")
    aapl_id = aapl.get("id")

    # 3) POST TSLA alert
    r = requests.post(
        f"{BASE}/alerts",
        headers=auth_headers(token),
        json={"symbol": "TSLA", "target_price": 250.0, "direction": "below", "enabled": True},
        timeout=15,
    )
    ok = r.status_code in (200, 201)
    tsla = r.json() if ok else {}
    ok = (
        ok
        and tsla.get("id")
        and tsla.get("symbol") == "TSLA"
        and tsla.get("direction") == "below"
        and tsla.get("target_price") == 250.0
        and tsla.get("triggered") is False
    )
    record("3. POST TSLA alert", ok, f"status={r.status_code} body={r.text[:300]}")
    tsla_id = tsla.get("id")

    # 4) GET list → contains both
    r = requests.get(f"{BASE}/alerts", headers=auth_headers(token), timeout=15)
    ok = r.status_code == 200
    symbols = {a["symbol"] for a in r.json()} if ok else set()
    ok = ok and "AAPL" in symbols and "TSLA" in symbols and len(r.json()) == 2
    record("4. GET /api/alerts (contains both)", ok, f"status={r.status_code} symbols={symbols}")

    # 5) PUT toggle enabled=false on AAPL
    r = requests.put(
        f"{BASE}/alerts/{aapl_id}",
        headers=auth_headers(token),
        json={"symbol": "AAPL", "target_price": 200.0, "direction": "above", "enabled": False},
        timeout=15,
    )
    ok = r.status_code == 200 and r.json().get("enabled") is False
    record(
        "5. PUT toggle enabled=false on AAPL",
        ok,
        f"status={r.status_code} enabled={r.json().get('enabled') if r.status_code == 200 else 'n/a'}",
    )

    # 6) PUT setting triggered=true on AAPL
    # NOTE: AlertIn model does NOT include `triggered` so the server will ignore it.
    # We expect 200 but the DB value of `triggered` will remain False.
    r = requests.put(
        f"{BASE}/alerts/{aapl_id}",
        headers=auth_headers(token),
        json={
            "symbol": "AAPL",
            "target_price": 200.0,
            "direction": "above",
            "enabled": False,
            "triggered": True,
        },
        timeout=15,
    )
    body = r.json() if r.status_code == 200 else {}
    ok_status = r.status_code == 200
    triggered_value = body.get("triggered")
    record(
        "6. PUT triggered=true on AAPL (200 expected)",
        ok_status,
        f"status={r.status_code} triggered={triggered_value} "
        f"(NOTE: AlertIn schema omits 'triggered', server ignores it — value stays False)",
    )

    # 7) DELETE TSLA
    r = requests.delete(f"{BASE}/alerts/{tsla_id}", headers=auth_headers(token), timeout=15)
    ok = r.status_code == 200
    record("7. DELETE TSLA alert", ok, f"status={r.status_code} body={r.text[:200]}")

    # 8) GET → TSLA gone
    r = requests.get(f"{BASE}/alerts", headers=auth_headers(token), timeout=15)
    ok = r.status_code == 200
    syms = {a["symbol"] for a in r.json()} if ok else set()
    ok = ok and "TSLA" not in syms and "AAPL" in syms and len(r.json()) == 1
    record("8. GET /api/alerts (TSLA gone)", ok, f"status={r.status_code} symbols={syms}")

    # 9a) PUT bogus id → 404
    bogus = str(uuid.uuid4())
    r = requests.put(
        f"{BASE}/alerts/{bogus}",
        headers=auth_headers(token),
        json={"symbol": "XYZ", "target_price": 1.0, "direction": "above", "enabled": True},
        timeout=15,
    )
    ok = r.status_code == 404
    record("9a. PUT bogus id → 404", ok, f"status={r.status_code} body={r.text[:200]}")

    # 9b) DELETE bogus id → 404 (NOTE: current implementation returns 200 always)
    r = requests.delete(f"{BASE}/alerts/{bogus}", headers=auth_headers(token), timeout=15)
    ok = r.status_code == 404
    record(
        "9b. DELETE bogus id → 404",
        ok,
        f"status={r.status_code} body={r.text[:200]} "
        f"(server delete endpoint unconditionally returns {{ok:true}} / 200)",
    )

    # 10) No auth → 401
    r = requests.get(f"{BASE}/alerts", timeout=15)
    ok = r.status_code == 401
    record("10a. GET /api/alerts no auth → 401", ok, f"status={r.status_code}")

    r = requests.post(
        f"{BASE}/alerts",
        json={"symbol": "NVDA", "target_price": 500.0, "direction": "above", "enabled": True},
        timeout=15,
    )
    ok = r.status_code == 401
    record("10b. POST /api/alerts no auth → 401", ok, f"status={r.status_code}")

    # cleanup: delete the AAPL alert we left
    if aapl_id:
        requests.delete(f"{BASE}/alerts/{aapl_id}", headers=auth_headers(token), timeout=15)

    # Summary
    print("\n=== SUMMARY ===")
    passed = sum(1 for _, ok, _ in results if ok)
    print(f"{passed}/{len(results)} passed")
    for name, ok, detail in results:
        print(f"  [{'PASS' if ok else 'FAIL'}] {name}")

    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
