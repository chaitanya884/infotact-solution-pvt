from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/webrtc", tags=["webrtc"])


class OfferPayload(BaseModel):
    type: str = Field(..., examples=["offer"])
    sdp: str = Field(..., examples=["v=0"])


@router.post("/offer")
def create_webrtc_answer(payload: OfferPayload) -> dict[str, str]:
    if payload.type != "offer" or not payload.sdp.strip():
        raise HTTPException(status_code=400, detail="Invalid WebRTC offer payload")
    return {"type": "answer", "sdp": payload.sdp}
