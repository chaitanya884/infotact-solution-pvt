
import numpy as np
from pathlib import Path

# Number of frames in our sample episode
T = 10
HEIGHT = 64
WIDTH = 64

def generate_frame(t):
    frame = np.zeros((HEIGHT, WIDTH, 3), dtype=np.uint8)

    # Sky background
    frame[:, :] = [135, 190, 235]

    # Green ground
    frame[40:, :] = [50, 150, 70]

    # Yellow sun
    yy, xx = np.ogrid[:HEIGHT, :WIDTH]
    sun_x = 12 + t * 4
    sun_y = 15
    sun = (xx - sun_x)**2 + (yy - sun_y)**2 <= 6**2
    frame[sun] = [255, 220, 50]

    return frame

# Generate all frames
frames = np.stack([generate_frame(t) for t in range(T)])

# Sample action labels
# 0 = No movement
# 1 = Forward
# 2 = Left
# 3 = Right
# 4 = Backward

actions = np.array(
    [1, 1, 1, 2, 2, 1, 3, 3, 1, 0],
    dtype=np.int64
)

# Save the dataset in the same folder
output_path = Path(__file__).parent / "sample_episode.npz"

np.savez_compressed(
    output_path,
    frames=frames,
    actions=actions
)

print("WorldForge sample dataset created!")
print("File:", output_path)
print("Frames shape:", frames.shape)
print("Actions shape:", actions.shape)
print("Frames data type:", frames.dtype)
print("Actions data type:", actions.dtype)
