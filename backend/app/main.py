from fastapi import FastAPI

from app.routes.episodes import router as episodes_router
from app.routes.health import router as health_router
from app.routes.webrtc import router as webrtc_router

app = FastAPI(title="WorldForge Backend")
app.include_router(health_router)
app.include_router(episodes_router)
app.include_router(webrtc_router)
