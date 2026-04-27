import os
import pytest
import requests
import uuid

# Use public URL for end-to-end testing
BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://trade-suite.preview.emergentagent.com").rstrip("/")

ADMIN_EMAIL = "admin@options.app"
ADMIN_PASSWORD = "Admin123!"


@pytest.fixture(scope="session")
def base_url():
    return BASE_URL


@pytest.fixture
def api_client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def admin_token():
    r = requests.post(
        f"{BASE_URL}/api/auth/login",
        json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
        timeout=15,
    )
    if r.status_code != 200:
        pytest.skip(f"Admin login failed: {r.status_code} {r.text}")
    return r.json()["access_token"]


@pytest.fixture(scope="session")
def admin_user():
    r = requests.post(
        f"{BASE_URL}/api/auth/login",
        json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
        timeout=15,
    )
    if r.status_code != 200:
        pytest.skip(f"Admin login failed: {r.status_code}")
    return r.json()["user"]


@pytest.fixture
def auth_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}


@pytest.fixture
def new_user():
    """Create a fresh user for isolation."""
    email = f"TEST_user_{uuid.uuid4().hex[:8]}@options.app"
    payload = {"email": email, "password": "Test1234!", "name": "TEST User"}
    r = requests.post(f"{BASE_URL}/api/auth/register", json=payload, timeout=15)
    assert r.status_code == 200, f"Register failed: {r.text}"
    data = r.json()
    yield {"email": email, "token": data["access_token"], "user": data["user"]}
    # cleanup not strictly required for users; left as-is
