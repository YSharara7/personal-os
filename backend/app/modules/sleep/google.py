"""Copies sleep from the Google Health API, where a Fitbit puts it."""

import uuid
from collections.abc import Callable
from datetime import datetime, timedelta
from urllib.parse import urlencode

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.db import utcnow
from app.modules.sleep.models import Sleep

SCOPE = "https://www.googleapis.com/auth/googlehealth.sleep.readonly"
# "reconcile" gives each night once, also when several devices recorded it.
SLEEP_URL = "https://health.googleapis.com/v4/users/me/dataTypes/sleep/dataPoints:reconcile"
DAYS_BACK = 30


def to_sleep(point: dict) -> Sleep | None:
    """None while Google is still working out how long the user slept."""
    sleep = point["sleep"]
    summary = sleep.get("summary", {})
    if "minutesAsleep" not in summary:
        return None
    # Google writes whole numbers as text.
    stages = {stage["type"]: int(stage.get("minutes", 0)) for stage in summary.get("stagesSummary", [])}
    has_stages = sleep.get("type") == "STAGES" and bool(stages)
    minutes = lambda stage: stages.get(stage, 0) if has_stages else None
    return Sleep(
        # The same sleep keeps its id when the copies are replaced.
        id=uuid.uuid5(uuid.NAMESPACE_URL, f"google-health:{point['dataPointName']}"),
        started_at=datetime.fromisoformat(sleep["interval"]["startTime"]),
        ended_at=datetime.fromisoformat(sleep["interval"]["endTime"]),
        is_main=bool(sleep.get("metadata", {}).get("mainSleep")),
        minutes_asleep=int(summary["minutesAsleep"]),
        minutes_deep=minutes("DEEP"),
        minutes_rem=minutes("REM"),
        minutes_light=minutes("LIGHT"),
    )


def copy_sleep(engine, request: Callable[..., dict], token: str) -> None:
    """Replaces the recent sleeps. Older ones stay. Raises ValueError or KeyError when Google's answer can't be read."""
    since = utcnow().replace(microsecond=0) - timedelta(days=DAYS_BACK)
    query = {"filter": f'sleep.interval.end_time >= "{since:%Y-%m-%dT%H:%M:%SZ}"', "pageSize": "25"}
    sleeps = []
    while True:
        page = request(f"{SLEEP_URL}?{urlencode(query)}", token=token)
        sleeps += [sleep for point in page.get("dataPoints", []) if (sleep := to_sleep(point))]
        if not page.get("nextPageToken"):
            break
        query["pageToken"] = page["nextPageToken"]
    with Session(engine) as db:
        db.execute(delete(Sleep).where(Sleep.ended_at >= since))
        db.add_all(sleeps)
        db.commit()
