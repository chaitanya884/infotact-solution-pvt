from pathlib import Path
import numpy as np


def summarize_npz_episode(path: Path) -> dict[str, object]:
    """Return a compact summary of a saved .npz episode for logging or checks."""
    with np.load(path, allow_pickle=False) as archive:
        keys = sorted(archive.files)
        if "frames" not in archive or "actions" not in archive:
            raise ValueError(f"Episode missing required keys; found {keys}")

        frames = archive["frames"]
        actions = archive["actions"]

        if frames.ndim != 4 or frames.shape[-1] != 3:
            raise ValueError(f"Expected frames shape (N, H, W, 3), got {frames.shape}")
        if actions.shape[0] != frames.shape[0]:
            raise ValueError(
                f"Episode length mismatch: {frames.shape[0]} frames vs {actions.shape[0]} actions"
            )

        return {
            "keys": keys,
            "frames": int(frames.shape[0]),
            "height": int(frames.shape[1]),
            "width": int(frames.shape[2]),
            "actions": int(actions.shape[0]),
            "dtype": str(frames.dtype),
        }
