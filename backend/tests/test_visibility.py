from datetime import UTC, datetime

from app.main import inject_signed_urls, normalize_datetime


def test_locked_capsule_has_no_media_or_message() -> None:
    """A locked capsule response should pass through without modification."""
    payload = {
        "id": "capsule-1",
        "title": "Future note",
        "unlock_at": "2030-01-01T00:00:00+00:00",
        "visibility": "public_link",
        "share_token": "tok",
        "created_at": "2026-01-01T00:00:00+00:00",
        "is_unlocked": False,
        "seconds_until_unlock": 99999,
        "media_count": 1,
    }
    result = inject_signed_urls(payload)
    assert "message" not in result
    assert "media" not in result
    assert "thumbnail_url" not in result


def test_inject_signed_urls_preserves_data_urls() -> None:
    """Legacy base64 data_urls should be left untouched."""
    payload = {
        "id": "capsule-1",
        "title": "Open note",
        "is_unlocked": True,
        "message": "Hello",
        "media": [
            {
                "id": "m1",
                "signed_url": "data:image/png;base64,abc",
                "storage_path": None,
                "media_type": "image/png",
            }
        ],
    }
    result = inject_signed_urls(payload)
    assert result["media"][0]["signed_url"] == "data:image/png;base64,abc"


def test_inject_signed_urls_returns_none_for_none() -> None:
    assert inject_signed_urls(None) is None


def test_inject_signed_urls_handles_list_payload() -> None:
    """The list endpoint wraps capsules in {"capsules": [...]}."""
    payload = {
        "capsules": [
            {
                "id": "c1",
                "title": "Cap",
                "is_unlocked": True,
                "message_snippet": "Hi",
                "thumbnail_url": "data:image/png;base64,xyz",
            },
            {
                "id": "c2",
                "title": "Locked",
                "is_unlocked": False,
                "seconds_until_unlock": 999,
            },
        ]
    }
    result = inject_signed_urls(payload)
    # Data-URL thumbnail preserved
    assert result["capsules"][0]["thumbnail_url"] == "data:image/png;base64,xyz"
    # Locked capsule untouched
    assert "thumbnail_url" not in result["capsules"][1]


def test_naive_datetimes_are_treated_as_utc() -> None:
    normalized = normalize_datetime("2026-01-01T12:00:00")
    assert normalized.tzinfo == UTC
