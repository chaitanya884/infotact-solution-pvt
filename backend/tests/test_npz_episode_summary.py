from pathlib import Path
import numpy as np
import pytest

from app.services.npz_episode_summary import summarize_npz_episode


def test_summarize_npz_episode_valid(tmp_path: Path) -> None:
    episode = tmp_path / "sample_episode.npz"
    np.savez_compressed(
        episode,
        frames=np.zeros((3, 240, 320, 3), dtype=np.uint8),
        actions=np.array([0, 1, 2], dtype=np.int64),
    )

    summary = summarize_npz_episode(episode)
    assert summary["frames"] == 3
    assert summary["height"] == 240
    assert summary["width"] == 320
    assert summary["actions"] == 3
    assert summary["keys"] == ["actions", "frames"]


def test_summarize_npz_episode_length_mismatch(tmp_path: Path) -> None:
    episode = tmp_path / "bad_episode.npz"
    np.savez_compressed(
        episode,
        frames=np.zeros((3, 240, 320, 3), dtype=np.uint8),
        actions=np.array([0, 1], dtype=np.int64),
    )

    with pytest.raises(ValueError, match="length mismatch"):
        summarize_npz_episode(episode)
