import getpass
from datetime import time
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.modules.settings.models import load_settings

router = APIRouter(prefix="/settings", tags=["settings"])
Db = Annotated[Session, Depends(get_session)]


class SettingsBase(BaseModel):
    """The defaults only mark the fields as optional. Fields that are left out don't change."""

    theme: Literal["system", "light", "dark"] = "system"
    name: Annotated[str, StringConstraints(strip_whitespace=True, max_length=50)] = ""
    show_quote: bool = True
    reminders_on: bool = True
    remind_at: time = time(9)
    sleep_goal_minutes: Annotated[int, Field(ge=5 * 60, le=12 * 60)] = 8 * 60


class SettingsUpdate(SettingsBase):
    model_config = ConfigDict(extra="forbid")


class SettingsOut(SettingsBase):
    model_config = ConfigDict(from_attributes=True)

    # The name of the Windows account, for a greeting without a name of the user's own.
    windows_name: str = Field(default_factory=lambda: getpass.getuser())


@router.get("", response_model=SettingsOut)
def read_settings(db: Db):
    return load_settings(db)


@router.patch("", response_model=SettingsOut)
def update_settings(body: SettingsUpdate, db: Db):
    settings = load_settings(db)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(settings, field, value)
    db.add(settings)
    db.commit()
    return settings
