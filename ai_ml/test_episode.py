
import numpy as np
from pathlib import Path

file_path = Path(__file__).parent / "sample_episode.npz"

data = np.load(file_path, allow_pickle=False)

print("Available keys:", data.files)

frames = data["frames"]
actions = data["actions"]

assert frames.shape == (10, 64, 64, 3)
assert frames.dtype == np.uint8
assert actions.shape == (10,)
assert actions.dtype == np.int64
assert len(frames) == len(actions)

print("\nDataset validation successful!")
print("Total frames:", len(frames))
print("Total actions:", len(actions))
print("Frame shape:", frames.shape)
print("Action values:", actions)

data.close()
