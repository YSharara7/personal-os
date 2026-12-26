"""An estimate of the energy during a day, from sleep alone. It is not Fitbit's readiness score, which Google doesn't share.

The score is ours: half of it is last night, the rest is the week and how unbroken the night was.
The shape of the day follows the three-process model of alertness (Åkerstedt and Folkard): energy builds up in sleep and
is used up while awake, follows the body clock, and is low just after waking up.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from math import cos, exp, pi

NEED = 8 * 60  # minutes a night, the middle of the 7 to 9 hours advised for adults
NOTHING = 3 * 60  # so little sleep counts as none
STEP = timedelta(minutes=30)
HOURS_AWAKE = 16


@dataclass
class Night:
    """Times are local."""

    started_at: datetime
    ended_at: datetime
    minutes_asleep: int


def between(value: float, low: float, high: float) -> float:
    """0 at `low` or below, 1 at `high` or above."""
    return min(1, max(0, (value - low) / (high - low)))


def score(nights: list[Night]) -> int:
    """From 0 to 100. The last night comes last. Nights without data are left out, not counted as no sleep."""
    last = nights[-1]
    week = sum(night.minutes_asleep for night in nights) / len(nights)
    in_bed = (last.ended_at - last.started_at).total_seconds() / 60
    unbroken = between(last.minutes_asleep / in_bed, 0.7, 0.9) if in_bed > 0 else 0
    parts = 0.5 * between(last.minutes_asleep, NOTHING, NEED) + 0.3 * between(week, NOTHING, NEED) + 0.2 * unbroken
    return round(100 * parts)


def clock_shift(nights: list[Night]) -> float:
    """How many hours later than usual people the user's body clock runs: the middle of their nights against 3:30."""
    middles = [night.started_at + (night.ended_at - night.started_at) / 2 for night in nights]
    # Counted from noon, because nights lie around midnight.
    hours = [(middle.hour + middle.minute / 60 - 12) % 24 for middle in middles]
    return sum(hours) / len(hours) - 15.5


def alertness(hours_awake: float, clock: float) -> float:
    """The model's scale: below 7 is sleepy, 14 is wide awake."""
    left = 2.4 + (14 - 2.4) * exp(-0.0353 * hours_awake)
    body_clock = 2.5 * cos(2 * pi * (clock - 16.8) / 24) + 0.5 * cos(2 * pi * (clock - 21.8) / 12)
    waking_up = -5.72 * exp(-1.51 * hours_awake)
    return left + body_clock + waking_up


def day(nights: list[Night]) -> list[tuple[datetime, int]]:
    """The level every half hour after waking up. The highest one is the score."""
    woke, shift = nights[-1].ended_at, clock_shift(nights)
    times = [woke + STEP * step for step in range(HOURS_AWAKE * 2 + 1)]
    levels = [
        max(0, alertness((at - woke).total_seconds() / 3600, at.hour + at.minute / 60 - shift) - 4) for at in times
    ]
    top = score(nights) / max(levels)
    return [(at, round(level * top)) for at, level in zip(times, levels)]
