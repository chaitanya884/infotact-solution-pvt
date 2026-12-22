import asyncio
from collections import deque
from dataclasses import dataclass, field
import json
import time
from typing import Any

from aiortc import RTCPeerConnection, RTCSessionDescription, VideoStreamTrack
import av
import numpy as np


class PlaygroundVideoTrack(VideoStreamTrack):
    """Generates a lightweight RGB video stream that reflects recent user actions."""

    kind = "video"

    def __init__(self, width: int = 320, height: int = 240, fps: int = 30) -> None:
        super().__init__()
        self.width = width
        self.height = height
        self.fps = fps
        self._frame_index = 0
        self._heading_offset = 0
        self._forward_pulse = 0.0
        self._last_action = "none"
        self._active_keys: set[str] = set()

    def apply_action(self, payload: dict[str, Any]) -> None:
        msg_type = payload.get("type")
        if msg_type == "reset":
            self._heading_offset = 0
            self._forward_pulse = 0.0
            self._active_keys.clear()
            self._last_action = "reset"
            return

        action = payload.get("action")
        pressed = bool(payload.get("pressed", False))
        if isinstance(action, str):
            self._last_action = action
            if pressed:
                self._active_keys.add(action)
                if action == "TURN_LEFT":
                    self._heading_offset = (self._heading_offset - 18) % self.width
                elif action == "TURN_RIGHT":
                    self._heading_offset = (self._heading_offset + 18) % self.width
                elif action == "MOVE_FORWARD":
                    self._forward_pulse = 1.0
            else:
                self._active_keys.discard(action)

    async def recv(self) -> av.VideoFrame:
        pts, time_base = await self.next_timestamp()

        if "TURN_LEFT" in self._active_keys:
            self._heading_offset = (self._heading_offset - 3) % self.width
        if "TURN_RIGHT" in self._active_keys:
            self._heading_offset = (self._heading_offset + 3) % self.width
        if "MOVE_FORWARD" in self._active_keys:
            self._forward_pulse = 1.0
        else:
            self._forward_pulse = max(0.0, self._forward_pulse - 0.06)

        y = np.linspace(0.0, 1.0, self.height, dtype=np.float32)[:, None]
        x = np.arange(self.width, dtype=np.float32)[None, :]

        # Scrolling horizon/grid to make TURN_LEFT / TURN_RIGHT / MOVE_FORWARD unmistakable
        grid_x = (np.arange(self.width) % 24) < 2
        horizon = int(self.height * (0.55 + 0.06 * self._forward_pulse))
        grid_y = (np.arange(self.height) % 24) < 2

        frame = np.zeros((self.height, self.width, 3), dtype=np.uint8)
        frame[:, :, 0] = np.clip(18 + 25 * y + 35 * self._forward_pulse, 0, 255).astype(np.uint8)
        frame[:, :, 1] = np.clip(24 + 45 * (1.0 - y), 0, 255).astype(np.uint8)
        frame[:, :, 2] = np.clip(42 + 60 * y, 0, 255).astype(np.uint8)

        frame[horizon:, :, 1] = np.clip(frame[horizon:, :, 1].astype(np.int16) + 28, 0, 255).astype(np.uint8)
        frame[grid_y, :, :] = [70, 110, 140]
        frame[:, grid_x, :] = [70, 110, 140]

        # Frame counter bar at the top edge for visual coherence / 30+ frame checks
        bar_len = int(((self._frame_index % 120) / 120.0) * self.width)
        frame[0:6, :bar_len] = [56, 214, 138]

        # Center reticle shifts slightly with last turn direction
        cx = int((self.width // 2 + (self._heading_offset % 40) - 20)) % self.width
        cy = self.height // 2
        frame[max(0, cy - 8):min(self.height, cy + 9), max(0, cx - 2):min(self.width, cx + 3)] = [255, 220, 90]
        frame[max(0, cy - 2):min(self.height, cy + 3), max(0, cx - 8):min(self.width, cx + 9)] = [255, 220, 90]

        self._frame_index += 1
        video_frame = av.VideoFrame.from_ndarray(frame, format="rgb24")
        video_frame.pts = pts
        video_frame.time_base = time_base
        await asyncio.sleep(max(0.0, (1.0 / self.fps) - 0.002))
        return video_frame


@dataclass
class WebRTCSessionManager:
    peers: set[RTCPeerConnection] = field(default_factory=set)
    action_queue: deque[dict[str, Any]] = field(default_factory=lambda: deque(maxlen=256))
    tracks: dict[RTCPeerConnection, PlaygroundVideoTrack] = field(default_factory=dict)

    async def accept_offer(self, sdp: str, sdp_type: str = "offer") -> dict[str, str]:
        pc = RTCPeerConnection()
        video_track = PlaygroundVideoTrack()
        self.peers.add(pc)
        self.tracks[pc] = video_track
        pc.addTrack(video_track)

        @pc.on("connectionstatechange")
        async def on_state_change() -> None:
            if pc.connectionState in ("failed", "closed", "disconnected"):
                self.peers.discard(pc)
                track = self.tracks.pop(pc, None)
                if track is not None:
                    track.stop()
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
                if isinstance(data, dict):
                    for active_track in self.tracks.values():
                        active_track.apply_action(data)

                if channel.readyState == "open":
                    ack_payload = {
                        "type": "ack",
                        "ack": data,
                        "queued": len(self.action_queue),
                        "server_ts": time.time(),
                    }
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
        for track in self.tracks.values():
            track.stop()
        self.tracks.clear()
        for pc in list(self.peers):
            await pc.close()
        self.peers.clear()
        self.action_queue.clear()