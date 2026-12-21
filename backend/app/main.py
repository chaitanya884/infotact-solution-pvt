import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes.episodes import router as episodes_router
from app.routes.health import router as health_router
from app.routes.webrtc import router as webrtc_router

origins_env = os.getenv("WORLDFORGE_CORS_ORIGINS", "http://localhost:5173,http://localhost:3000")
allowed_origins = [origin.strip() for origin in origins_env.split(",") if origin.strip()]

app = FastAPI(title="WorldForge Backend")
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(health_router)
app.include_router(episodes_router)
app.include_router(webrtc_router)
