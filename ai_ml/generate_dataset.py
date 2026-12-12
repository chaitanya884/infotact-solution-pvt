import numpy as np
from pathlib import Path
# WorldForge dataset settings
NUM_EPISODES = 5
FRAMES_PER_EPISODE = 30
HEIGHT = 64
WIDTH = 64
# Save episodes inside the dataset folder
OUTPUT_DIR = Path(__file__).parent / "dataset"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

def generate_frame(t, episode_number):
    frame = np.zeros((HEIGHT, WIDTH, 3), dtype=np.uint8)

    for y in range(HEIGHT):
        frame[y, :, 0] = 100 + y
        frame[y, :, 1] = 150 + y // 2
        frame[y, :, 2] = 210

    # Green landscape
    for x in range(WIDTH):
        hill = int(25 + 5 * np.sin(x / 8 + episode_number))
        frame[hill:, x] = [40, 130, 55]

    # River
    frame[43:53, :, :] = [30, 110, 210]

    # Moving sun
    sun_x = 8 + (t * 4) % 48
    sun_y = 12 + episode_number % 5

    yy, xx = np.ogrid[:HEIGHT, :WIDTH]
    mask = ((xx - sun_x) ** 2 + (yy - sun_y) ** 2) <= 25

    frame[mask] = [255, 220, 70]

    return frame

# Provisional action values
# These are placeholder actions for dataset testing.
action_values = np.array(
    [1, 1, 2, 2, 1, 3, 3, 4, 1, 0],
    dtype=np.int64
)


# Generate 10 separate episodes
for episode in range(1, NUM_EPISODES + 1):

    frames = np.stack([
        generate_frame(t, episode)
        for t in range(FRAMES_PER_EPISODE)
    ])
    actions = np.resize(action_values, FRAMES_PER_EPISODE)

    file_path = OUTPUT_DIR / f"episode_{episode:03d}.npz"

    np.savez_compressed(
        file_path,
        frames=frames,
        actions=actions
    )

    print(f"Created: {file_path.name}")
    print("Frames:", frames.shape, frames.dtype)
    print("Actions:", actions.shape, actions.dtype)
    print("-" * 35)

print("\nWorldForge dataset generation completed!")
print("Total episodes:", NUM_EPISODES)
print("Total frames:", NUM_EPISODES * FRAMES_PER_EPISODE)
print("Dataset location:", OUTPUT_DIR)
