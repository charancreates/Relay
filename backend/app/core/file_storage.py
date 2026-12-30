import shutil
import uuid
from pathlib import Path
from typing import BinaryIO

from app.core.config import settings


def _path(key: str) -> Path:
    return settings.UPLOAD_DIR / key


def save_file(source: BinaryIO) -> str:
    """Store the content under a random name and return that name."""
    key = uuid.uuid4().hex
    settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    source.seek(0)
    try:
        with _path(key).open("xb") as target:
            shutil.copyfileobj(source, target)
    except OSError:
        delete_file(key)
        raise
    return key


def find_file(key: str) -> Path | None:
    path = _path(key)
    return path if path.is_file() else None


def delete_file(key: str) -> None:
    _path(key).unlink(missing_ok=True)
