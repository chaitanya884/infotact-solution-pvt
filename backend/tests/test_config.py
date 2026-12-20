import importlib
from pathlib import Path

from app import config


def test_data_dir_default_is_path() -> None:
    assert isinstance(config.DATA_DIR, Path)


def test_data_dir_respects_env_override(monkeypatch, tmp_path: Path) -> None:
    custom_dir = tmp_path / "episodes"
    custom_dir.mkdir()
    monkeypatch.setenv("WORLDFORGE_DATA_DIR", str(custom_dir))

    reloaded = importlib.reload(config)
    try:
        assert reloaded.DATA_DIR == custom_dir
    finally:
        monkeypatch.delenv("WORLDFORGE_DATA_DIR", raising=False)
        importlib.reload(config)
