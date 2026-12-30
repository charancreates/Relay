"""Keeps uploaded files in a private Supabase Storage bucket, or on this computer.

Supabase is used when SUPABASE_URL is set. The rest of the app does not know which one is in use.
"""

import logging
import uuid
from functools import lru_cache
from pathlib import Path
from typing import Any, BinaryIO

import httpx

from app.core.config import settings
from app.core.exceptions import StorageUnavailableError

logger = logging.getLogger(__name__)

# Supabase deletes at most this many files in one request.
DELETE_BATCH = 1000


def save_file(source: BinaryIO, content_type: str) -> str:
    """Store the content under a random name and return that name."""
    key = uuid.uuid4().hex
    source.seek(0)
    content = source.read()
    if settings.SUPABASE_URL:
        upload_to_supabase(key, content, content_type)
        return key
    settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    try:
        _path(key).write_bytes(content)
    except OSError:
        delete_files([key])
        raise
    return key


def read_file(key: str) -> bytes | None:
    """Return the content, or None when the file does not exist."""
    if settings.SUPABASE_URL:
        path = f"object/{settings.SUPABASE_BUCKET}/{key}"
        response = supabase_request("GET", path, missing_ok=True)
        return None if response is None else response.content
    file = _path(key)
    return file.read_bytes() if file.is_file() else None


def delete_files(keys: list[str]) -> None:
    """Call this after the commit. A failure only leaves unused files, so it is logged."""
    try:
        if settings.SUPABASE_URL:
            for start in range(0, len(keys), DELETE_BATCH):
                batch = keys[start : start + DELETE_BATCH]
                supabase_request(
                    "DELETE", f"object/{settings.SUPABASE_BUCKET}", json={"prefixes": batch}
                )
        else:
            for key in keys:
                _path(key).unlink(missing_ok=True)
    except (OSError, StorageUnavailableError):
        logger.exception("Could not delete stored files: %s", ", ".join(keys))


def upload_to_supabase(key: str, content: bytes, content_type: str) -> None:
    supabase_request(
        "POST",
        f"object/{settings.SUPABASE_BUCKET}/{key}",
        content=content,
        headers={"Content-Type": content_type, "x-upsert": "true"},
    )


def supabase_request(
    method: str, path: str, *, missing_ok: bool = False, **options: Any
) -> httpx.Response | None:
    """Call the Storage API. With `missing_ok`, a missing file or bucket gives None."""
    try:
        response = _supabase().request(method, path, **options)
    except httpx.HTTPError as exc:
        logger.error("Supabase Storage %s failed: %r", method, exc)
        raise StorageUnavailableError from exc
    if response.is_success:
        return response
    if missing_ok and _is_missing(response, bucket=path.startswith("bucket/")):
        return None
    logger.error(
        "Supabase Storage %s answered %s: %s", method, response.status_code, response.text[:300]
    )
    raise StorageUnavailableError


def _is_missing(response: httpx.Response, *, bucket: bool) -> bool:
    """Supabase can answer 400 with the real status, 404, in the body."""
    try:
        body = response.json()
    except ValueError:
        return False
    if response.status_code != 404 and str(body.get("statusCode")) != "404":
        return False
    # A missing bucket is a setup mistake, so do not report it as a missing file.
    return bucket or "bucket" not in str(body).lower()


@lru_cache
def _supabase() -> httpx.Client:
    key = settings.SUPABASE_SECRET_KEY.get_secret_value()
    headers = {"apikey": key}
    # Only the older service_role key is a JWT. New sb_secret_ keys must not be sent as a bearer.
    if key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {key}"
    return httpx.Client(
        base_url=f"{settings.SUPABASE_URL}/storage/v1/",
        headers=headers,
        timeout=httpx.Timeout(30, connect=5),
    )


def _path(key: str) -> Path:
    return settings.UPLOAD_DIR / key
