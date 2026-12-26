from datetime import datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_session, utcnow
from app.modules.calendar import service as google
from app.modules.settings.models import load_settings
from app.modules.sleep import energy
from app.modules.sleep.models import Sleep

router = APIRouter(prefix="/sleep", tags=["sleep"])


class NightOut(BaseModel):
    """Times are local."""

    started_at: datetime
    ended_at: datetime
    minutes_asleep: int
    minutes_awake: int
    minutes_deep: int | None
    minutes_rem: int | None
    minutes_light: int | None


class EnergyPoint(BaseModel):
    at: datetime
    level: int


class EnergyOut(BaseModel):
    """An estimate, from 0 to 100."""

    score: int
    points: list[EnergyPoint]


class SleepOut(BaseModel):
    # Signed in to Google, and allowed to see sleep.
    google_connected: bool
    connected: bool
    connecting: bool
    sign_in_ended: bool
    error: str | None
    # Null until the night that ended today has arrived.
    night: NightOut | None
    # Over the nights of the last 7 days that have data.
    week_average: int | None
    energy: EnergyOut | None


def local(moment: datetime) -> datetime:
    return moment.astimezone().replace(tzinfo=None)


def recent_nights(db: Session) -> list[Sleep]:
    """The main sleep of each of the last 7 days, by the day the user woke up."""
    today = datetime.now().date()
    nights: dict = {}
    for sleep in db.scalars(select(Sleep).where(Sleep.ended_at >= utcnow() - timedelta(days=8)).order_by(Sleep.ended_at)):
        woke_on = local(sleep.ended_at).date()
        best = nights.get(woke_on)
        if woke_on > today - timedelta(days=7) and (
            best is None or (sleep.is_main, sleep.minutes_asleep) > (best.is_main, best.minutes_asleep)
        ):
            nights[woke_on] = sleep
    return [nights[day] for day in sorted(nights)]


@router.get("", response_model=SleepOut)
def read_sleep(request: Request, db: Annotated[Session, Depends(get_session)]):
    """Last night, the week, and an estimate of today's energy."""
    state: google.State = request.app.state.calendar
    credentials = google.stored() or {}
    found = recent_nights(db)
    nights = [energy.Night(local(sleep.started_at), local(sleep.ended_at), sleep.minutes_asleep) for sleep in found]
    out = SleepOut(
        google_connected=bool(credentials),
        connected=bool(credentials.get("can_read_sleep")),
        connecting=state.attempt is not None,
        sign_in_ended=state.sign_in_ended,
        error=state.sleep_error,
        night=None,
        week_average=round(sum(night.minutes_asleep for night in nights) / len(nights)) if nights else None,
        energy=None,
    )
    if nights and nights[-1].ended_at.date() == datetime.now().date():
        last, sleep = nights[-1], found[-1]
        in_bed = round((last.ended_at - last.started_at).total_seconds() / 60)
        out.night = NightOut(
            started_at=last.started_at,
            ended_at=last.ended_at,
            minutes_asleep=sleep.minutes_asleep,
            minutes_awake=max(0, in_bed - sleep.minutes_asleep),
            minutes_deep=sleep.minutes_deep,
            minutes_rem=sleep.minutes_rem,
            minutes_light=sleep.minutes_light,
        )
        goal = load_settings(db).sleep_goal_minutes
        points = [EnergyPoint(at=at, level=level) for at, level in energy.day(nights, goal)]
        out.energy = EnergyOut(score=energy.score(nights, goal), points=points)
    return out
