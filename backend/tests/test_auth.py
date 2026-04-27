"""Auth flow tests: register, login, /me, preferences, 401 handling."""
import requests
import uuid


def test_login_admin_returns_token_and_user(base_url):
    r = requests.post(
        f"{base_url}/api/auth/login",
        json={"email": "admin@options.app", "password": "Admin123!"},
        timeout=15,
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert "access_token" in data and isinstance(data["access_token"], str) and len(data["access_token"]) > 20
    assert "user" in data
    user = data["user"]
    assert user["email"] == "admin@options.app"
    assert user["role"] == "admin"
    assert "id" in user and isinstance(user["id"], str)
    # ensure no _id leakage
    assert "_id" not in user
    assert "password_hash" not in user


def test_login_admin_wrong_password(base_url):
    r = requests.post(
        f"{base_url}/api/auth/login",
        json={"email": "admin@options.app", "password": "WrongPass!"},
        timeout=15,
    )
    assert r.status_code == 401


def test_register_new_user_and_me(base_url):
    email = f"TEST_reg_{uuid.uuid4().hex[:8]}@options.app"
    r = requests.post(
        f"{base_url}/api/auth/register",
        json={"email": email, "password": "Test1234!", "name": "TEST Reg"},
        timeout=15,
    )
    assert r.status_code == 200, r.text
    data = r.json()
    token = data["access_token"]
    # backend lowercases emails on register
    assert data["user"]["email"] == email.lower()
    assert data["user"]["role"] == "user"
    assert data["user"]["preferences"]["theme"] == "dark"
    assert "_id" not in data["user"]

    # /me with bearer
    me = requests.get(
        f"{base_url}/api/auth/me",
        headers={"Authorization": f"Bearer {token}"},
        timeout=15,
    )
    assert me.status_code == 200, me.text
    me_data = me.json()
    assert me_data["email"] == email.lower()
    assert me_data["id"] == data["user"]["id"]
    assert "_id" not in me_data
    assert "password_hash" not in me_data


def test_register_duplicate_email_rejected(base_url):
    r = requests.post(
        f"{base_url}/api/auth/register",
        json={"email": "admin@options.app", "password": "Anything123!", "name": "Dup"},
        timeout=15,
    )
    assert r.status_code == 400


def test_register_invalid_email_rejected(base_url):
    r = requests.post(
        f"{base_url}/api/auth/register",
        json={"email": "not-an-email", "password": "Test1234!", "name": "Bad"},
        timeout=15,
    )
    assert r.status_code == 422


def test_register_short_password_rejected(base_url):
    r = requests.post(
        f"{base_url}/api/auth/register",
        json={"email": f"TEST_short_{uuid.uuid4().hex[:6]}@x.com", "password": "abc", "name": "Short"},
        timeout=15,
    )
    assert r.status_code == 422


def test_me_without_token_returns_401(base_url):
    r = requests.get(f"{base_url}/api/auth/me", timeout=15)
    assert r.status_code == 401


def test_me_with_invalid_token_returns_401(base_url):
    r = requests.get(
        f"{base_url}/api/auth/me",
        headers={"Authorization": "Bearer not.a.real.token"},
        timeout=15,
    )
    assert r.status_code == 401


def test_update_preferences(base_url, admin_token):
    headers = {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}
    new_prefs = {"default_expiration_days": 45, "risk_tolerance": "high", "theme": "light"}
    r = requests.put(f"{base_url}/api/auth/preferences", headers=headers, json=new_prefs, timeout=15)
    assert r.status_code == 200, r.text
    user = r.json()
    assert user["preferences"]["default_expiration_days"] == 45
    assert user["preferences"]["risk_tolerance"] == "high"
    assert user["preferences"]["theme"] == "light"

    # verify via /me
    me = requests.get(f"{base_url}/api/auth/me", headers=headers, timeout=15).json()
    assert me["preferences"]["theme"] == "light"

    # restore defaults
    requests.put(
        f"{base_url}/api/auth/preferences",
        headers=headers,
        json={"default_expiration_days": 30, "risk_tolerance": "moderate", "theme": "dark"},
        timeout=15,
    )
