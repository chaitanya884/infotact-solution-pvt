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
