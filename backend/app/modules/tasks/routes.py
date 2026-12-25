import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_session, utcnow
from app.modules.tasks.models import Task
from app.modules.tasks.schemas import TaskCounts, TaskCreate, TaskOut, TaskUpdate, View

router = APIRouter(prefix="/tasks", tags=["tasks"])
Db = Annotated[Session, Depends(get_session)]


def get_task(task_id: uuid.UUID, db: Db) -> Task:
    task = db.get(Task, task_id)
    if task is None:
        raise HTTPException(404, "Task not found")
    return task


FoundTask = Annotated[Task, Depends(get_task)]


def view_filters() -> dict[View | None, tuple]:
    # The server runs on the user's laptop, so its local date is the user's date.
    today = date.today()
    is_open = Task.completed_at.is_(None)
    return {
        None: (),
        "today": (is_open, Task.due_on == today),
        "upcoming": (is_open, Task.due_on > today),
        "overdue": (is_open, Task.due_on < today),
        "completed": (Task.completed_at.is_not(None),),
    }


@router.get("", response_model=list[TaskOut])
def list_tasks(
    db: Db,
    view: View | None = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    """Open tasks first, by due date, highest priority, then newest. Then completed ones, latest first."""
    order = (
        Task.completed_at.is_not(None),
        Task.completed_at.desc(),
        Task.due_on.asc().nulls_last(),
        Task.priority.desc().nulls_last(),
        Task.created_at.desc(),
        Task.id,
    )
    query = select(Task).where(*view_filters()[view]).order_by(*order)
    return db.scalars(query.limit(limit).offset(offset)).all()


@router.get("/counts", response_model=TaskCounts)
def count_tasks(db: Db):
    """Open tasks in each view."""
    filters = view_filters()

    def count(*where) -> int:
        return db.scalar(select(func.count()).select_from(Task).where(*where))

    return TaskCounts(
        all=count(Task.completed_at.is_(None)),
        today=count(*filters["today"]),
        upcoming=count(*filters["upcoming"]),
        overdue=count(*filters["overdue"]),
    )


@router.post("", response_model=TaskOut, status_code=201)
def create_task(body: TaskCreate, db: Db):
    task = Task(**body.model_dump())
    db.add(task)
    db.commit()
    return task


@router.patch("/{task_id}", response_model=TaskOut)
def update_task(body: TaskUpdate, task: FoundTask, db: Db):
    if body.title is not None:
        task.title = body.title
    if body.completed is False:
        task.completed_at = None
    elif body.completed and task.completed_at is None:
        task.completed_at = utcnow()
    # Null clears these two, so only a field that was sent counts.
    for field in body.model_fields_set & {"due_on", "priority"}:
        setattr(task, field, getattr(body, field))
    db.commit()
    return task


@router.delete("/{task_id}", status_code=204)
def delete_task(task: FoundTask, db: Db):
    db.delete(task)
    db.commit()
