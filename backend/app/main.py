from __future__ import annotations

from datetime import UTC, datetime
from pathlib import PurePosixPath
from secrets import token_urlsafe
from typing import Any
from uuid import uuid4

import httpx
from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from .config import get_settings
from .schemas import AuthenticatedUser, UpdateUnlockRequest, Visibility
from .security import get_current_user
from .supabase_client import get_service_client

IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
TITLE_LIMIT = 120
MESSAGE_LIMIT = 10000

app = FastAPI(title="Digital Time Capsule API", version="1.0.0")

settings = get_settings()


@app.middleware("http")
async def strip_vercel_api_prefix(request, call_next):
    if request.scope["path"] == "/api":
        request.scope["path"] = "/"
    elif request.scope["path"].startswith("/api/"):
        request.scope["path"] = request.scope["path"][4:]
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Datetime helpers
# ---------------------------------------------------------------------------

def now_utc() -> datetime:
    return datetime.now(UTC)


def normalize_datetime(value: datetime | str) -> datetime:
    if isinstance(value, str):
        value = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


# ---------------------------------------------------------------------------
# Validation helpers
# ---------------------------------------------------------------------------

def require_non_empty(value: str, field_name: str, limit: int) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=f"{field_name} is required")
    if len(cleaned) > limit:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"{field_name} must be {limit} characters or fewer",
        )
    return cleaned


def require_future_unlock(value: datetime) -> datetime:
    unlock_at = normalize_datetime(value)
    if unlock_at <= now_utc():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unlock date must be in the future",
        )
    return unlock_at


def require_visibility(value: str) -> Visibility:
    if value not in {"private", "public_link"}:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid visibility")
    return value  # type: ignore[return-value]


# ---------------------------------------------------------------------------
# Supabase PostgREST RPC helper
# ---------------------------------------------------------------------------

def rpc(function_name: str, payload: dict[str, Any], token: str | None = None) -> Any:
    settings = get_settings()
    settings.require_supabase()
    bearer = token or settings.supabase_anon_key
    try:
        response = httpx.post(
            f"{settings.supabase_url.rstrip('/')}/rest/v1/rpc/{function_name}",
            headers={
                "apikey": settings.supabase_anon_key,
                "authorization": f"Bearer {bearer}",
                "content-type": "application/json",
            },
            json=payload,
            timeout=30,
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Supabase request failed") from exc

    if response.status_code >= 400:
        detail = "Request failed"
        try:
            body = response.json()
            detail = body.get("message") or body.get("details") or detail
        except ValueError:
            detail = response.text or detail

        if "not found" in detail.lower():
            status_code = status.HTTP_404_NOT_FOUND
        elif "future" in detail.lower():
            status_code = status.HTTP_422_UNPROCESSABLE_ENTITY
        elif "unlocked" in detail.lower():
            status_code = status.HTTP_409_CONFLICT
        else:
            status_code = status.HTTP_400_BAD_REQUEST
        raise HTTPException(status_code=status_code, detail=detail)

    if not response.content:
        return None
    return response.json()


# ---------------------------------------------------------------------------
# Media upload — files go to Supabase Storage, not base64 in DB
# ---------------------------------------------------------------------------

def extension_for_upload(file: UploadFile) -> str:
    suffix = PurePosixPath(file.filename or "").suffix.lower()
    allowed = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
    if suffix in allowed:
        return suffix
    return {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/gif": ".gif",
    }.get(file.content_type or "", ".img")


async def upload_media(files: list[UploadFile], user_id: str) -> list[dict[str, Any]]:
    """Validate and upload images to Supabase Storage.

    Returns a list of dicts with storage_path, media_type, file_size_bytes
    ready to be passed to the api_create_capsule RPC.
    """
    settings = get_settings()
    if len(files) > settings.max_upload_files:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Upload up to {settings.max_upload_files} images",
        )

    storage = get_service_client().storage.from_(settings.supabase_storage_bucket)
    uploaded: list[dict[str, Any]] = []

    for file in files:
        if not file.filename:
            continue
        if file.content_type not in IMAGE_TYPES:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"{file.filename} is not a supported image type",
            )
        content = await file.read()
        if len(content) > settings.max_upload_bytes:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"{file.filename} is larger than the upload limit",
            )

        storage_path = f"{user_id}/{uuid4()}{extension_for_upload(file)}"
        try:
            storage.upload(
                path=storage_path,
                file=content,
                file_options={"content-type": file.content_type},
            )
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to upload {file.filename}",
            ) from exc

        uploaded.append(
            {
                "storage_path": storage_path,
                "media_type": file.content_type,
                "file_size_bytes": len(content),
            }
        )

    return uploaded


# ---------------------------------------------------------------------------
# Signed URL injection — post-process RPC responses
# ---------------------------------------------------------------------------

def inject_signed_urls(payload: Any) -> Any:
    """Walk a capsule response and generate signed URLs for Storage media.

    Handles both single capsule dicts and list-style responses with a
    'capsules' key. Backward-compatible: if signed_url is already a
    data-URL (base64), it is left as-is.
    """
    if payload is None:
        return payload

    settings = get_settings()

    def _sign(storage_path: str) -> str:
        storage = get_service_client().storage.from_(settings.supabase_storage_bucket)
        result = storage.create_signed_url(storage_path, settings.signed_url_ttl_seconds)
        return result.get("signedURL") or result.get("signedUrl", "")

    def _process_capsule(capsule: dict[str, Any]) -> dict[str, Any]:
        # Detail view — media list
        media_list = capsule.get("media")
        if isinstance(media_list, list):
            for item in media_list:
                signed = item.get("signed_url")
                path = item.get("storage_path")
                if not signed and path:
                    item["signed_url"] = _sign(path)

        # List/summary view — thumbnail
        thumb = capsule.get("thumbnail_url")
        thumb_path = capsule.get("thumbnail_storage_path")
        if not thumb and thumb_path:
            capsule["thumbnail_url"] = _sign(thumb_path)

        return capsule

    # Single capsule dict
    if isinstance(payload, dict):
        # List endpoint returns {"capsules": [...]}
        capsules = payload.get("capsules")
        if isinstance(capsules, list):
            payload["capsules"] = [_process_capsule(c) for c in capsules]
            return payload
        # Detail/public endpoint returns a single capsule
        if "id" in payload:
            return _process_capsule(payload)

    return payload


# ---------------------------------------------------------------------------
# API Endpoints
# ---------------------------------------------------------------------------

@app.post("/capsules", status_code=status.HTTP_201_CREATED)
async def create_capsule(
    title: str = Form(...),
    message: str = Form(...),
    unlock_at: datetime = Form(...),
    visibility: str = Form("private"),
    files: list[UploadFile] = File(default_factory=list),
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    clean_title = require_non_empty(title, "Title", TITLE_LIMIT)
    clean_message = require_non_empty(message, "Message", MESSAGE_LIMIT)
    clean_unlock_at = require_future_unlock(unlock_at)
    clean_visibility = require_visibility(visibility)
    media = await upload_media(files, user.id)
    share_token = token_urlsafe(24) if clean_visibility == "public_link" else None

    result = rpc(
        "api_create_capsule",
        {
            "p_title": clean_title,
            "p_message": clean_message,
            "p_unlock_at": clean_unlock_at.isoformat(),
            "p_visibility": clean_visibility,
            "p_share_token": share_token,
            "p_media": media,
        },
        user.token,
    )
    return inject_signed_urls(result)


@app.get("/capsules")
def list_capsules(
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, list[dict[str, Any]]]:
    result = rpc("api_list_capsules", {}, user.token)
    return inject_signed_urls(result)


@app.get("/capsules/{capsule_id}")
def get_capsule(
    capsule_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    result = rpc("api_get_capsule", {"p_id": capsule_id}, user.token)
    return inject_signed_urls(result)


@app.patch("/capsules/{capsule_id}/unlock-date")
def update_unlock_date(
    capsule_id: str,
    request: UpdateUnlockRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    clean_unlock_at = require_future_unlock(request.unlock_at)
    result = rpc(
        "api_update_unlock_date",
        {"p_id": capsule_id, "p_unlock_at": clean_unlock_at.isoformat()},
        user.token,
    )
    return inject_signed_urls(result)


@app.delete("/capsules/{capsule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_capsule(
    capsule_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    rpc("api_delete_capsule", {"p_id": capsule_id}, user.token)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/public/capsules/{share_token}")
def get_public_capsule(share_token: str) -> dict[str, Any]:
    result = rpc("api_get_public_capsule", {"p_share_token": share_token})
    return inject_signed_urls(result)


@app.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    rpc("api_delete_me", {}, user.token)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
