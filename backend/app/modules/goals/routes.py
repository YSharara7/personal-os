import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_session, utcnow
from app.modules.goals.models import Goal
from app.modules.goals.schemas import GoalCreate, GoalOut, GoalUpdate

router = APIRouter(prefix="/goals", tags=["goals"])
Db = Annotated[Session, Depends(get_session)]


def get_goal(goal_id: uuid.UUID, db: Db) -> Goal:
    goal = db.get(Goal, goal_id)
    if goal is None:
        raise HTTPException(404, "Goal not found")
    return goal


FoundGoal = Annotated[Goal, Depends(get_goal)]


@router.get("", response_model=list[GoalOut])
def list_goals(db: Db):
    """Open ones first, then by date. Those without a date come last."""
    return db.scalars(
        select(Goal).order_by(Goal.completed_at.is_not(None), Goal.due_on.is_(None), Goal.due_on, Goal.created_at, Goal.id)
    ).all()


@router.post("", response_model=GoalOut, status_code=201)
def create_goal(body: GoalCreate, db: Db):
    goal = Goal(**body.model_dump())
    db.add(goal)
    db.commit()
    return goal


@router.patch("/{goal_id}", response_model=GoalOut)
def update_goal(body: GoalUpdate, goal: FoundGoal, db: Db):
    if body.title is not None:
        goal.title = body.title
    if "due_on" in body.model_fields_set:
        goal.due_on = body.due_on
    if body.completed is False:
        goal.completed_at = None
    elif body.completed and goal.completed_at is None:
        goal.completed_at = utcnow()
    db.commit()
    return goal


@router.delete("/{goal_id}", status_code=204)
def delete_goal(goal: FoundGoal, db: Db):
    db.delete(goal)
    db.commit()
