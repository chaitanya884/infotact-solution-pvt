import os
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.services.webrtc_peer import WebRTCSessionManager

router = APIRouter(prefix="/webrtc", tags=["webrtc"])
peer_manager = WebRTCSessionManager()


class OfferPayload(BaseModel):
    type: str
    sdp: str


def _is_live_webrtc_enabled() -> bool:
    return os.getenv("WORLDFORGE_WEBRTC_LIVE", "0") == "1"


@router.post("/offer")
async def create_answer(payload: OfferPayload) -> dict[str, str]:
    if payload.type != "offer":
        raise HTTPException(status_code=400, detail="SDP type must be 'offer'")
    if not payload.sdp.strip():
        raise HTTPException(status_code=400, detail="SDP must not be empty")

    if _is_live_webrtc_enabled():
        return await peer_manager.accept_offer(sdp=payload.sdp, sdp_type=payload.type)

    return {"type": "answer", "sdp": payload.sdp}


@router.get("/actions")
async def list_pending_actions(limit: int = 32) -> dict[str, object]:
    safe_limit = max(1, min(limit, 256))
    return {"actions": peer_manager.pop_actions(max_items=safe_limit)}