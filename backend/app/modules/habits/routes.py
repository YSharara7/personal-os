import uuid
from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.modules.habits.models import Habit, habit_logs, streaks
from app.modules.habits.schemas import COLORS, HabitCreate, HabitOut, HabitUpdate

router = APIRouter(prefix="/habits", tags=["habits"])
Db = Annotated[Session, Depends(get_session)]

# 26 weeks, which is what the interface draws.
RECENT_DAYS = 182
MAX_ON_HOME = 6


def get_habit(habit_id: uuid.UUID, db: Db) -> Habit:
    habit = db.get(Habit, habit_id)
    if habit is None:
        raise HTTPException(404, "Habit not found")
    return habit


FoundHabit = Annotated[Habit, Depends(get_habit)]


def home_is_full(db: Session) -> bool:
    return db.scalar(select(func.count(Habit.id)).where(Habit.on_home)) >= MAX_ON_HOME


def describe(db: Session, habit: Habit) -> HabitOut:
    # The server runs on the user's laptop, so its local date is the user's date.
    today = date.today()
    done = set(db.scalars(select(habit_logs.c.done_on).where(habit_logs.c.habit_id == habit.id)))
    recent = sorted(day for day in done if day > today - timedelta(days=RECENT_DAYS))
    current, longest = streaks(done, habit.days, today)
    return HabitOut(
        id=habit.id,
        name=habit.name,
        days=habit.days,
        color=habit.color,
        on_home=habit.on_home,
        streak=current,
        longest_streak=longest,
        done_on=recent,
    )


@router.get("", response_model=list[HabitOut])
def list_habits(db: Db):
    """Oldest first, so that new ones are added at the end."""
    return [describe(db, habit) for habit in db.scalars(select(Habit).order_by(Habit.created_at, Habit.id)).all()]


@router.post("", response_model=HabitOut, status_code=201)
def create_habit(body: HabitCreate, db: Db):
    # Each new habit gets the next color, so they are easy to tell apart.
    color = COLORS[db.scalar(select(func.count(Habit.id))) % len(COLORS)]
    habit = Habit(**body.model_dump(), color=color, on_home=not home_is_full(db))
    db.add(habit)
    db.commit()
    return describe(db, habit)


@router.patch("/{habit_id}", response_model=HabitOut)
def update_habit(body: HabitUpdate, habit: FoundHabit, db: Db):
    if body.on_home and not habit.on_home and home_is_full(db):
        raise HTTPException(400, f"The home page shows {MAX_ON_HOME} habits at most")
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(habit, field, value)
    db.commit()
    return describe(db, habit)


@router.delete("/{habit_id}", status_code=204)
def delete_habit(habit: FoundHabit, db: Db):
    """Deletes its history too."""
    db.delete(habit)
    db.commit()


@router.put("/{habit_id}/logs/{done_on}", response_model=HabitOut)
def mark_done(done_on: date, habit: FoundHabit, db: Db):
    if done_on > date.today():
        raise HTTPException(400, "That day has not come yet")
    db.execute(insert(habit_logs).values(habit_id=habit.id, done_on=done_on).on_conflict_do_nothing())
    db.commit()
    return describe(db, habit)


@router.delete("/{habit_id}/logs/{done_on}", response_model=HabitOut)
def mark_not_done(done_on: date, habit: FoundHabit, db: Db):
    db.execute(delete(habit_logs).where(habit_logs.c.habit_id == habit.id, habit_logs.c.done_on == done_on))
    db.commit()
    return describe(db, habit)
