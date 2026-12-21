from collections import deque
import json
from dataclasses import dataclass, field
from typing import Any

from aiortc import RTCPeerConnection, RTCSessionDescription


@dataclass
class WebRTCSessionManager:
    peers: set[RTCPeerConnection] = field(default_factory=set)
    action_queue: deque[dict[str, Any]] = field(default_factory=lambda: deque(maxlen=256))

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
                if isinstance(message, str):
                    try:
                        data = json.loads(message)
                        if not isinstance(data, dict):
                            data = {"value": data}
                    except json.JSONDecodeError:
                        data = {"raw": message}
                else:
                    data = {"raw_bytes_len": len(message)}

                self.action_queue.append(data)
                if channel.readyState == "open":
                    ack_payload = {"type": "ack", "ack": data, "queued": len(self.action_queue)}
                    if isinstance(data, dict) and isinstance(data.get("t"), (int, float)):
                        ack_payload["t"] = data["t"]
                    channel.send(json.dumps(ack_payload))

        await pc.setRemoteDescription(RTCSessionDescription(sdp=sdp, type=sdp_type))
        answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        return {"type": pc.localDescription.type, "sdp": pc.localDescription.sdp}

    def pop_actions(self, max_items: int = 32) -> list[dict[str, Any]]:
        items: list[dict[str, Any]] = []
        while self.action_queue and len(items) < max_items:
            items.append(self.action_queue.popleft())
        return items

    async def close_all(self) -> None:
        for pc in list(self.peers):
            await pc.close()
        self.peers.clear()
        self.action_queue.clear()