from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_webrtc_offer_valid():
    response = client.post("/webrtc/offer", json={"type": "offer", "sdp": "v=0"})
    assert response.status_code == 200
    assert response.json() == {"type": "answer", "sdp": "v=0"}


def test_webrtc_offer_invalid_type():
    response = client.post("/webrtc/offer", json={"type": "answer", "sdp": "v=0"})
    assert response.status_code in (400, 422)


def test_webrtc_offer_empty_sdp():
    response = client.post("/webrtc/offer", json={"type": "offer", "sdp": "   "})
    assert response.status_code in (400, 422)
