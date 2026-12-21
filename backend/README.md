# WorldForge Backend

FastAPI backend for WorldForge (`raja` branch), covering health checks, episode metadata routes, `.npz` summary loading, WebRTC offer signaling, and configurable CORS.

## Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:PYTHONPATH = "."
uvicorn app.main:app --reload
$env:PYTHONPATH = "."
pytest

## WebRTC Live Mode & Optional Dependencies
- Default `POST /webrtc/offer` returns the validated echo answer so automated tests and Swagger smoke checks work without a browser peer.
- Set `WORLDFORGE_WEBRTC_LIVE=1` before starting Uvicorn to negotiate real `aiortc` `RTCPeerConnection` sessions and buffer incoming DataChannel keyboard/action JSON messages (drainable via `GET /webrtc/actions`).
- `torch` and any external video/CUDA packages are intentionally kept out of the base `requirements.txt` on `raja` until the inference loop integration is finalized.
