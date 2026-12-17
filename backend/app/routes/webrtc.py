from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/webrtc", tags=["webrtc"])


class OfferPayload(BaseModel):
    sdp: str
    type: str


@router.post("/offer")
def create_webrtc_answer(payload: OfferPayload) -> dict[str, str]:
    if payload.type != "offer" or not payload.sdp.strip():
        raise HTTPException(status_code=400, detail="Invalid WebRTC offer payload")

    return {
        "type": "answer",
        "sdp": payload.sdp,
    }
