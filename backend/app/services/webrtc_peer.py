import json
from dataclasses import dataclass, field
from typing import Any

from aiortc import RTCPeerConnection, RTCSessionDescription


@dataclass
class WebRTCSessionManager:
    peers: set[RTCPeerConnection] = field(default_factory=set)

    async def accept_offer(self, sdp: str, sdp_type: str = "offer") -> dict[str, str]:
        pc = RTCPeerConnection()
        self.peers.add(pc)

        @pc.on("connectionstatechange")
        async def on_state_change() -> None:
            if pc.connectionState in ("failed", "closed", "disconnected"):
                self.peers.discard(pc)
                await pc.close()

        @pc.on("datachannel")
        def on_datachannel(channel: Any) -> None:
            @channel.on("message")
            def on_message(message: Any) -> None:
                # Replace with your Member 2 action queue / PyTorch step hook
                if isinstance(message, str):
                    try:
                        data = json.loads(message)
                    except json.JSONDecodeError:
                        data = {"raw": message}
                    if channel.readyState == "open":
                        channel.send(json.dumps({"ack": data}))

        await pc.setRemoteDescription(RTCSessionDescription(sdp=sdp, type=sdp_type))
        answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        return {"type": pc.localDescription.type, "sdp": pc.localDescription.sdp}

    async def close_all(self) -> None:
        for pc in list(self.peers):
            await pc.close()
        self.peers.clear()