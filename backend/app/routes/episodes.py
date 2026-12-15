from fastapi import APIRouter

from app.config import DATA_DIR

router = APIRouter(prefix="/episodes", tags=["episodes"])


@router.get("")
def list_episodes() -> dict[str, list[str]]:
    if not DATA_DIR.exists() or not DATA_DIR.is_dir():
        return {"episodes": []}

    episode_ids = sorted(path.stem for path in DATA_DIR.glob("*.npz") if path.is_file())
    return {"episodes": episode_ids}
