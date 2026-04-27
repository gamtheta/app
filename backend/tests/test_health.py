"""Health check endpoint tests."""
import requests


def test_health_root(base_url):
    r = requests.get(f"{base_url}/api/", timeout=10)
    assert r.status_code == 200
    data = r.json()
    assert data.get("status") == "ok"
    assert data.get("service") == "Options Analyzer API"
