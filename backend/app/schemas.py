from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


Visibility = Literal["private", "public_link"]


class AuthenticatedUser(BaseModel):
    id: str
    email: str | None = None
    token: str = ""


class UpdateUnlockRequest(BaseModel):
    unlock_at: datetime


class ErrorResponse(BaseModel):
    detail: str

