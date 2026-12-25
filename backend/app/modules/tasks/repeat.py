"""When a repeating task is due next."""

import calendar
from collections.abc import Iterator
from datetime import date, timedelta
from itertools import count


def add_months(start: date, months: int) -> date:
    """The same day in a later month, or that month's last day if it is shorter."""
    year, month = divmod(start.year * 12 + start.month - 1 + months, 12)
    return date(year, month + 1, min(start.day, calendar.monthrange(year, month + 1)[1]))


def dates(repeat: str, anchor: date) -> Iterator[date]:
    """Every date from the anchor on. Counting from the anchor keeps "the 31st" from becoming the 28th for good."""
    for n in count():
        if repeat == "monthly":
            yield add_months(anchor, n)
        elif repeat == "yearly":
            yield add_months(anchor, 12 * n)
        else:
            day = anchor + timedelta(days=n * (7 if repeat == "weekly" else 1))
            if repeat != "weekdays" or day.weekday() < 5:
                yield day


def next_date(repeat: str, anchor: date, due_on: date, today: date) -> date:
    """The first date after this one that has not passed yet, so missed ones don't pile up."""
    return next(day for day in dates(repeat, anchor) if day > due_on and day >= today)
