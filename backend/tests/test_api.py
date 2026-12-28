from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"

def test_path_traversal_rejected():
    response = client.get("/api/videos/..%2F..%2Fetc%2Fpasswd/download")
    assert response.status_code in (400, 404)
