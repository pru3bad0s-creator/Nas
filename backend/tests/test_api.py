from fastapi.testclient import TestClient
from app import main

client = TestClient(main.app)

def test_health():
    response = client.get("/healthz")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"

def test_path_traversal_rejected():
    response = client.get("/api/videos/..%2F..%2Fetc%2Fpasswd/download")
    assert response.status_code in (400, 404)

def test_list_move_and_delete_video(tmp_path, monkeypatch):
    root = tmp_path / "videos"
    root.mkdir()
    (root / "sample.mp4").write_bytes(b"test-video")
    monkeypatch.setattr(main, "LOCAL_ROOT", root)
    monkeypatch.setattr(main, "ACTIVE_STORAGE", "local")

    listed = client.get("/api/videos")
    assert listed.status_code == 200
    assert listed.json()["count"] == 1

    moved = client.post("/api/videos/move", json={
        "source": "sample.mp4",
        "destination": "archive/sample-renamed.mp4",
    })
    assert moved.status_code == 200
    assert (root / "archive" / "sample-renamed.mp4").read_bytes() == b"test-video"

    deleted = client.delete("/api/videos/archive/sample-renamed.mp4")
    assert deleted.status_code == 200
    assert not (root / "archive" / "sample-renamed.mp4").exists()

def test_remote_storage_requires_mount(monkeypatch, tmp_path):
    remote = tmp_path / "remote"
    remote.mkdir()
    monkeypatch.setattr(main, "REMOTE_ROOT", remote)
    monkeypatch.setattr(main.os.path, "ismount", lambda path: False)
    response = client.put("/api/storage", json={"mode": "remote"})
    assert response.status_code == 409
