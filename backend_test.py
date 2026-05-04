"""
Backend Test: Expo push-token endpoints + remote push dispatch on alert trigger.

Scenarios:
 1-7: /api/auth/push-token POST/DELETE, idempotency, validation, auth enforcement.
 8-10: /api/alerts POST + PUT(triggered=true) silent push dispatch + DELETE cleanup.
"""

import os
import sys
import json
import requests

BASE_URL = "https://trade-suite.preview.emergentagent.com/api"
EMAIL = "testuser@options.app"
PASSWORD = "Test1234!"
NAME = "Test User"

TOKEN_ABC = "ExponentPushToken[abc123]"
TOKEN_XYZ = "ExponentPushToken[xyz999]"

results = []


def record(name, ok, detail=""):
    status = "PASS" if ok else "FAIL"
    print(f"[{status}] {name} :: {detail}")
    results.append((name, ok, detail))


def ensure_user():
    """Login or register the test user; return access_token."""
    r = requests.post(f"{BASE_URL}/auth/login", json={"email": EMAIL, "password": PASSWORD}, timeout=15)
    if r.status_code == 200:
        return r.json()["access_token"]
    # register
    r = requests.post(
        f"{BASE_URL}/auth/register",
        json={"email": EMAIL, "password": PASSWORD, "name": NAME},
        timeout=15,
    )
    if r.status_code == 200:
        return r.json()["access_token"]
    raise RuntimeError(f"Unable to login or register: login-status={r.status_code} body={r.text}")


def main():
    token = ensure_user()
    auth = {"Authorization": f"Bearer {token}"}

    # ---- Scenario 1: POST /auth/push-token (ios, first token) -> 200 {ok:true}
    r = requests.post(f"{BASE_URL}/auth/push-token",
                      json={"token": TOKEN_ABC, "platform": "ios"},
                      headers=auth, timeout=15)
    ok = r.status_code == 200 and r.json().get("ok") is True
    record("S1 POST push-token (abc123/ios) returns 200 {ok:true}", ok,
           f"status={r.status_code} body={r.text[:200]}")

    # ---- Scenario 2: idempotent re-register of same token -> still 200
    r2 = requests.post(f"{BASE_URL}/auth/push-token",
                       json={"token": TOKEN_ABC, "platform": "ios"},
                       headers=auth, timeout=15)
    ok2 = r2.status_code == 200 and r2.json().get("ok") is True
    record("S2 POST push-token (abc123 again, idempotent) returns 200 {ok:true}", ok2,
           f"status={r2.status_code} body={r2.text[:200]}")

    # ---- Scenario 3: second distinct token on android -> 200
    r3 = requests.post(f"{BASE_URL}/auth/push-token",
                       json={"token": TOKEN_XYZ, "platform": "android"},
                       headers=auth, timeout=15)
    ok3 = r3.status_code == 200 and r3.json().get("ok") is True
    record("S3 POST push-token (xyz999/android) returns 200 {ok:true}", ok3,
           f"status={r3.status_code} body={r3.text[:200]}")

    # ---- Scenario 4: empty token -> 400 "token is required"
    r4 = requests.post(f"{BASE_URL}/auth/push-token",
                       json={"token": "", "platform": "ios"},
                       headers=auth, timeout=15)
    ok4 = r4.status_code == 400 and "token is required" in r4.text
    record("S4 POST push-token empty -> 400 'token is required'", ok4,
           f"status={r4.status_code} body={r4.text[:200]}")

    # ---- Scenario 5: DELETE /auth/push-token?token=abc -> 200 {ok:true}
    r5 = requests.delete(f"{BASE_URL}/auth/push-token",
                         params={"token": TOKEN_ABC},
                         headers=auth, timeout=15)
    ok5 = r5.status_code == 200 and r5.json().get("ok") is True
    record("S5 DELETE push-token?token=abc123 returns 200 {ok:true}", ok5,
           f"status={r5.status_code} body={r5.text[:200]}")

    # ---- Scenario 6: POST without auth -> 401
    r6 = requests.post(f"{BASE_URL}/auth/push-token",
                       json={"token": TOKEN_ABC, "platform": "ios"},
                       timeout=15)
    ok6 = r6.status_code == 401
    record("S6 POST push-token WITHOUT auth -> 401", ok6,
           f"status={r6.status_code} body={r6.text[:200]}")

    # ---- Scenario 7: DELETE without auth -> 401
    r7 = requests.delete(f"{BASE_URL}/auth/push-token",
                         params={"token": "anything"}, timeout=15)
    ok7 = r7.status_code == 401
    record("S7 DELETE push-token WITHOUT auth -> 401", ok7,
           f"status={r7.status_code} body={r7.text[:200]}")

    # ---- Scenario 8: Create AAPL alert
    r8 = requests.post(f"{BASE_URL}/alerts",
                       json={"symbol": "AAPL", "target_price": 150, "direction": "above", "enabled": True},
                       headers=auth, timeout=15)
    ok8 = r8.status_code == 200 and r8.json().get("triggered") is False
    alert_id = r8.json().get("id") if r8.status_code == 200 else None
    record("S8 POST /alerts AAPL 150 above enabled=true -> 200, triggered=false", ok8,
           f"status={r8.status_code} body={r8.text[:220]}")

    if not alert_id:
        record("Abort: cannot continue without alert id", False, "")
        return _summary()

    # ---- Scenario 9a: PUT triggered=true -> 200 with triggered=true (with only fake xyz999 push token still on user)
    r9 = requests.put(f"{BASE_URL}/alerts/{alert_id}",
                      json={"symbol": "AAPL", "target_price": 150, "direction": "above",
                            "enabled": True, "triggered": True},
                      headers=auth, timeout=20)
    ok9 = (r9.status_code == 200 and r9.json().get("triggered") is True
           and r9.status_code < 500)
    record("S9 PUT /alerts/{id} triggered=true returns 200 (no 5xx from fake push)", ok9,
           f"status={r9.status_code} body={r9.text[:220]}")

    # ---- Scenario 9b: second PUT triggered=true again -> still 200 (no re-dispatch)
    r9b = requests.put(f"{BASE_URL}/alerts/{alert_id}",
                       json={"symbol": "AAPL", "target_price": 150, "direction": "above",
                             "enabled": True, "triggered": True},
                       headers=auth, timeout=20)
    ok9b = r9b.status_code == 200 and r9b.json().get("triggered") is True
    record("S9b Second PUT triggered=true still 200 (no re-dispatch)", ok9b,
           f"status={r9b.status_code} body={r9b.text[:220]}")

    # ---- Also test: remove xyz token then PUT triggered on a fresh alert (no tokens at all)
    requests.delete(f"{BASE_URL}/auth/push-token", params={"token": TOKEN_XYZ},
                    headers=auth, timeout=15)
    # create another alert
    rC = requests.post(f"{BASE_URL}/alerts",
                       json={"symbol": "MSFT", "target_price": 300, "direction": "above", "enabled": True},
                       headers=auth, timeout=15)
    msft_id = rC.json().get("id") if rC.status_code == 200 else None
    rC2 = requests.put(f"{BASE_URL}/alerts/{msft_id}",
                       json={"symbol": "MSFT", "target_price": 300, "direction": "above",
                             "enabled": True, "triggered": True},
                       headers=auth, timeout=20) if msft_id else None
    okC = rC2 is not None and rC2.status_code == 200 and rC2.json().get("triggered") is True
    record("S9c PUT triggered=true with ZERO push tokens -> 200 (silent skip)", okC,
           f"status={getattr(rC2, 'status_code', None)} body={(rC2.text[:220] if rC2 else '')}")

    # ---- Scenario 10: Cleanup: DELETE the alerts
    r10 = requests.delete(f"{BASE_URL}/alerts/{alert_id}", headers=auth, timeout=15)
    ok10 = r10.status_code == 200 and r10.json().get("ok") is True
    record("S10 DELETE /alerts/{id} -> 200 {ok:true}", ok10,
           f"status={r10.status_code} body={r10.text[:200]}")
    if msft_id:
        requests.delete(f"{BASE_URL}/alerts/{msft_id}", headers=auth, timeout=15)

    return _summary()


def _summary():
    print("\n=== SUMMARY ===")
    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    for name, ok, detail in results:
        print(f"  [{'PASS' if ok else 'FAIL'}] {name}")
    print(f"\n{passed}/{total} passed")
    return passed == total


if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)
