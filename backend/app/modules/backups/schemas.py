from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints


class NewPassword(BaseModel):
    model_config = ConfigDict(extra="forbid")

    password: Annotated[str, StringConstraints(min_length=10, max_length=200)]


class RestoreRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    password: Annotated[str, StringConstraints(min_length=1, max_length=200)]


class BackupOut(BaseModel):
    name: str
    created_at: datetime


class BackupStatus(BaseModel):
    password_set: bool
    folder: str
    onedrive_signed_in: bool
    error: str | None
    backups: list[BackupOut]
