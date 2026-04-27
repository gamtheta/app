"""Focused re-validation of the /api/alerts bug fixes (Options Analyzer).

Scenarios (per review request):
 1. POST /api/alerts → 200, triggered=false
 2. PUT /api/alerts/{id} with triggered=true → 200, response.triggered MUST be true
 3. GET /api/alerts → AAPL alert must show triggered=true
 4. PUT /api/alerts/{id} WITHOUT triggered field → 200, target_price updated,
    triggered MUST remain true (exclude_none must not wipe it)
 5. DELETE /api/alerts/bogus-non-existent-id → MUST now return 404
 6. DELETE /api/alerts/{real_id} → 200
 7. DELETE /api/alerts/{same_real_id} again → 404
"""

import os
import sys
import requests

BASE = "https://trade-suite.preview.emergentagent.com/api"
EMAIL = "testuser@options.app"
PASSWORD = "Test1234!"
NAME = "Test User"


def login_or_register() -> str:
    r = requests.post(f"{BASE}/auth/login", json={"email": EMAIL, "password": PASSWORD}, timeout=20)
    if r.status_code == 200:
        return r.json()["access_token"]
    # Try to register a fresh user
    r = requests.post(
        f"{BASE}/auth/register",
        json={"email": EMAIL, "password": PASSWORD, "name": NAME},
        timeout=20,
    )
    if r.status_code == 200:
        return r.json()["access_token"]
    print(f"Auth failed: login={r.status_code}, body={r.text}")
    sys.exit(1)


def hdr(token: str):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def cleanup(token: str):
    r = requests.get(f"{BASE}/alerts", headers=hdr(token), timeout=20)
    if r.status_code == 200:
        for a in r.json():
            requests.delete(f"{BASE}/alerts/{a['id']}", headers=hdr(token), timeout=20)


def main() -> int:
    failures = []
    token = login_or_register()
    print(f"✅ Authenticated as {EMAIL}")
    cleanup(token)

    # --- Scenario 1: POST creates with triggered=false ---
    r = requests.post(
        f"{BASE}/alerts",
        json={"symbol": "AAPL", "target_price": 200.0, "direction": "above", "enabled": True},
        headers=hdr(token),
        timeout=20,
    )
    print(f"[1] POST /alerts → {r.status_code} {r.text[:200]}")
    if r.status_code != 200:
        failures.append(f"Scenario 1: expected 200, got {r.status_code}")
        print("Aborting further tests — POST failed")
        return 1
    body = r.json()
    alert_id = body["id"]
    if body.get("triggered") is not False:
        failures.append(f"Scenario 1: expected triggered=false in response, got {body.get('triggered')!r}")
    if body.get("symbol") != "AAPL" or body.get("target_price") != 200.0:
        failures.append(f"Scenario 1: symbol/target_price mismatch in response: {body}")

    # --- Scenario 2: PUT with triggered=true must persist and be reflected in response ---
    r = requests.put(
        f"{BASE}/alerts/{alert_id}",
        json={
            "symbol": "AAPL",
            "target_price": 200.0,
            "direction": "above",
            "enabled": True,
            "triggered": True,
        },
        headers=hdr(token),
        timeout=20,
    )
    print(f"[2] PUT /alerts/{{id}} triggered=true → {r.status_code} {r.text[:200]}")
    if r.status_code != 200:
        failures.append(f"Scenario 2: expected 200, got {r.status_code}: {r.text}")
    else:
        body2 = r.json()
        if body2.get("triggered") is not True:
            failures.append(
                f"Scenario 2 (PRIMARY BUG FIX): response.triggered expected True, got {body2.get('triggered')!r}"
            )

    # --- Scenario 3: GET list must reflect triggered=true ---
    r = requests.get(f"{BASE}/alerts", headers=hdr(token), timeout=20)
    print(f"[3] GET /alerts → {r.status_code}")
    if r.status_code != 200:
        failures.append(f"Scenario 3: GET expected 200, got {r.status_code}")
    else:
        items = r.json()
        match = next((a for a in items if a["id"] == alert_id), None)
        if not match:
            failures.append("Scenario 3: AAPL alert missing from GET list")
        elif match.get("triggered") is not True:
            failures.append(
                f"Scenario 3 (PRIMARY BUG FIX): AAPL alert in list expected triggered=True, got {match.get('triggered')!r}"
            )

    # --- Scenario 4: PUT WITHOUT triggered → triggered MUST remain True; target_price updated ---
    r = requests.put(
        f"{BASE}/alerts/{alert_id}",
        json={"symbol": "AAPL", "target_price": 205.0, "direction": "above", "enabled": True},
        headers=hdr(token),
        timeout=20,
    )
    print(f"[4] PUT /alerts/{{id}} (no triggered) → {r.status_code} {r.text[:200]}")
    if r.status_code != 200:
        failures.append(f"Scenario 4: expected 200, got {r.status_code}: {r.text}")
    else:
        body4 = r.json()
        if body4.get("target_price") != 205.0:
            failures.append(f"Scenario 4: target_price expected 205.0, got {body4.get('target_price')!r}")
        if body4.get("triggered") is not True:
            failures.append(
                f"Scenario 4 (PRIMARY BUG FIX — exclude_none preservation): triggered expected True, got {body4.get('triggered')!r}"
            )

    # Double-check via GET as well
    r = requests.get(f"{BASE}/alerts", headers=hdr(token), timeout=20)
    if r.status_code == 200:
        match = next((a for a in r.json() if a["id"] == alert_id), None)
        if match and match.get("triggered") is not True:
            failures.append(
                f"Scenario 4 (DB state): GET after triggered-less PUT shows triggered={match.get('triggered')!r}, expected True"
            )

    # --- Scenario 5: DELETE bogus id → 404 ---
    r = requests.delete(f"{BASE}/alerts/bogus-non-existent-id", headers=hdr(token), timeout=20)
    print(f"[5] DELETE /alerts/bogus-non-existent-id → {r.status_code} {r.text[:200]}")
    if r.status_code != 404:
        failures.append(
            f"Scenario 5 (PRIMARY BUG FIX): DELETE bogus id expected 404, got {r.status_code}: {r.text}"
        )

    # --- Scenario 6: DELETE real id → 200 ---
    r = requests.delete(f"{BASE}/alerts/{alert_id}", headers=hdr(token), timeout=20)
    print(f"[6] DELETE /alerts/{{real_id}} → {r.status_code} {r.text[:200]}")
    if r.status_code != 200:
        failures.append(f"Scenario 6: DELETE real id expected 200, got {r.status_code}: {r.text}")

    # --- Scenario 7: DELETE same id again → 404 ---
    r = requests.delete(f"{BASE}/alerts/{alert_id}", headers=hdr(token), timeout=20)
    print(f"[7] DELETE /alerts/{{same_real_id}} again → {r.status_code} {r.text[:200]}")
    if r.status_code != 404:
        failures.append(
            f"Scenario 7 (PRIMARY BUG FIX): Re-DELETE same id expected 404, got {r.status_code}: {r.text}"
        )

    print("\n========== RESULT ==========")
    if failures:
        for f in failures:
            print(f"❌ {f}")
        print(f"\nTotal failures: {len(failures)}")
        return 1
    print("✅ All 7 focused scenarios passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
