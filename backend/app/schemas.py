from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: str = "ok"


class EpisodeInfo(BaseModel):
    episode_id: str
    frames: int | None = None
    actions: int | None = None
