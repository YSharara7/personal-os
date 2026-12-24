import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_session, utcnow
from app.modules.tasks.models import Task
from app.modules.tasks.schemas import TaskCreate, TaskOut, TaskUpdate

router = APIRouter(prefix="/tasks", tags=["tasks"])
Db = Annotated[Session, Depends(get_session)]


def get_task(task_id: uuid.UUID, db: Db) -> Task:
    task = db.get(Task, task_id)
    if task is None:
        raise HTTPException(404, "Task not found")
    return task


FoundTask = Annotated[Task, Depends(get_task)]


@router.get("", response_model=list[TaskOut])
def list_tasks(
    db: Db,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    """Open tasks first, then newest first."""
    order = (Task.completed_at.is_not(None), Task.created_at.desc(), Task.id)
    return db.scalars(select(Task).order_by(*order).limit(limit).offset(offset)).all()


@router.post("", response_model=TaskOut, status_code=201)
def create_task(body: TaskCreate, db: Db):
    task = Task(title=body.title)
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
    db.commit()
    return task


@router.delete("/{task_id}", status_code=204)
def delete_task(task: FoundTask, db: Db):
    db.delete(task)
    db.commit()
