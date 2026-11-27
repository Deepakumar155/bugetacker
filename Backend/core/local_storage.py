"""
Local disk storage helper for attachments when ATTACHMENT_STORAGE_BACKEND == "local".
"""
from pathlib import Path
from fastapi import HTTPException, status

from core.config import settings


def _base_upload_dir() -> Path:
    base = Path(settings.LOCAL_UPLOAD_DIR).resolve()
    base.mkdir(parents=True, exist_ok=True)
    return base


def _resolve_safe_path(object_key: str) -> Path:
    base = _base_upload_dir()
    target = (base / object_key).resolve()
    if not target.is_relative_to(base):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid attachment storage key",
        )
    return target


def save_local_file(object_key: str, data: bytes) -> Path:
    """Write attachment bytes to local upload directory."""
    target = _resolve_safe_path(object_key)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return target


def get_local_file_path(object_key: str) -> Path:
    """Return resolved local file path and verify it exists."""
    target = _resolve_safe_path(object_key)
    if not target.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Attachment file not found on storage",
        )
    return target


def delete_local_file(object_key: str) -> None:
    """Delete attachment file from local disk if it exists."""
    target = _resolve_safe_path(object_key)
    if target.is_file():
        target.unlink()
