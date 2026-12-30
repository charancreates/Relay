"""Prepare Supabase Storage: python -m app.db.setup_storage

Creates the private bucket if it is missing and copies the files kept on this computer into it.
It is safe to run again, and local files are never deleted.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import StorageUnavailableError
from app.core.file_storage import supabase_request, upload_to_supabase
from app.db.session import SessionLocal
from app.models.attachment import Attachment
from app.services.attachment_service import EXTENSIONS_BY_TYPE, MAX_FILE_BYTES


def create_bucket() -> bool:
    """Return True when the bucket was created, False when it was already there."""
    name = settings.SUPABASE_BUCKET
    response = supabase_request("GET", f"bucket/{name}", missing_ok=True)
    if response is None:
        body = {
            "id": name,
            "name": name,
            "public": False,
            "file_size_limit": MAX_FILE_BYTES,
            "allowed_mime_types": sorted(EXTENSIONS_BY_TYPE),
        }
        supabase_request("POST", "bucket", json=body)
        return True
    if response.json()["public"]:
        raise SystemExit(f"Bucket '{name}' is public. Make it private in Supabase first.")
    return False


def copy_local_files(db: Session) -> int:
    copied = 0
    for attachment in db.scalars(select(Attachment)):
        path = settings.UPLOAD_DIR / attachment.storage_key
        if path.is_file():
            upload_to_supabase(attachment.storage_key, path.read_bytes(), attachment.content_type)
            copied += 1
    return copied


def main() -> None:
    if not settings.SUPABASE_URL:
        raise SystemExit("Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env first.")
    try:
        created = create_bucket()
        print(f"Bucket '{settings.SUPABASE_BUCKET}' {'created' if created else 'already exists'}.")
        with SessionLocal() as db:
            print(f"Copied {copy_local_files(db)} local files.")
    except StorageUnavailableError:
        raise SystemExit("Supabase refused the request. Check the URL and key in .env.") from None


if __name__ == "__main__":
    main()
