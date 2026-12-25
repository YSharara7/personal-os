import uuid
from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.db import get_session, utcnow
from app.modules.projects.models import Milestone, Project
from app.modules.tasks.models import Tag, Task, task_tags
from app.modules.tasks.repeat import next_date
from app.modules.tasks.schemas import (
    SubtaskCreate,
    SubtaskOut,
    TagOut,
    TaskCounts,
    TaskCreate,
    TaskOut,
    TaskUpdate,
    View,
)

router = APIRouter(prefix="/tasks", tags=["tasks"])
tags_router = APIRouter(prefix="/tags", tags=["tags"])
Db = Annotated[Session, Depends(get_session)]


def get_task(task_id: uuid.UUID, db: Db) -> Task:
    task = db.get(Task, task_id)
    if task is None:
        raise HTTPException(404, "Task not found")
    return task


FoundTask = Annotated[Task, Depends(get_task)]


def check_due_date(task: Task) -> None:
    if task.due_on is None and task.due_time is not None:
        raise HTTPException(400, "A due time needs a due date")
    if task.due_on is None and task.repeat is not None:
        raise HTTPException(400, "A repeating task needs a due date")


def add_next(db: Session, task: Task) -> None:
    """A repeating task was completed: hand the repeating over to a new, open copy."""
    due_on = next_date(task.repeat, task.repeat_anchor, task.due_on, date.today())
    copied = ("title", "due_time", "priority", "repeat", "repeat_anchor", "project_id", "milestone_id")
    db.add(
        Task(
            **{field: getattr(task, field) for field in copied},
            due_on=due_on,
            tags=list(task.tags),
            subtasks=[Task(title=subtask.title) for subtask in task.subtasks],
            repeated_from_id=task.id,
        )
    )
    task.repeat = None


def take_back_next(db: Session, task: Task) -> None:
    """A completed repeating task was unticked: undo add_next, unless the copy was changed since."""
    copy = db.scalar(select(Task).where(Task.repeated_from_id == task.id, Task.completed_at.is_(None)))
    if copy is not None and copy.updated_at - copy.created_at < timedelta(seconds=1):
        task.repeat = copy.repeat
        db.delete(copy)


def check_project(db: Session, task: Task) -> None:
    # Without this, looking up the project would first save a task that may be wrong.
    with db.no_autoflush:
        if task.project_id is not None and db.get(Project, task.project_id) is None:
            raise HTTPException(400, "Project not found")
        if task.milestone_id is not None:
            milestone = db.get(Milestone, task.milestone_id)
            if milestone is None or milestone.project_id != task.project_id:
                raise HTTPException(400, "That milestone is not in the task's project")


def find_or_make_tags(db: Session, names: list[str]) -> list[Tag]:
    tags = {}
    for name in names:
        if name.lower() not in tags:
            tags[name.lower()] = db.scalar(select(Tag).where(Tag.name == name)) or Tag(name=name)
    return list(tags.values())


def delete_unused_tags(db: Session) -> None:
    db.flush()
    db.execute(delete(Tag).where(Tag.id.not_in(select(task_tags.c.tag_id))))


def view_filters() -> dict[View | None, tuple]:
    """Main tasks only: subtasks are shown inside their task."""
    # The server runs on the user's laptop, so its local date is the user's date.
    today = date.today()
    is_main = Task.parent_id.is_(None)
    is_open = is_main & Task.completed_at.is_(None)
    return {
        None: (is_main,),
        "today": (is_open, Task.due_on == today),
        "upcoming": (is_open, Task.due_on > today),
        "overdue": (is_open, Task.due_on < today),
        "completed": (is_main, Task.completed_at.is_not(None)),
    }


@router.get("", response_model=list[TaskOut])
def list_tasks(
    db: Db,
    view: View | None = None,
    tag: str | None = None,
    project_id: uuid.UUID | None = None,
    due_from: date | None = None,
    due_to: date | None = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    """Open tasks first, by due date and time, highest priority, then newest. Then completed ones, latest first."""
    order = (
        Task.completed_at.is_not(None),
        Task.completed_at.desc(),
        Task.due_on.asc().nulls_last(),
        Task.due_time.asc().nulls_last(),
        Task.priority.desc().nulls_last(),
        Task.created_at.desc(),
        Task.id,
    )
    query = select(Task).where(*view_filters()[view]).order_by(*order)
    query = query.options(selectinload(Task.tags), selectinload(Task.subtasks))
    if tag is not None:
        query = query.where(Task.tags.any(Tag.name == tag))
    if project_id is not None:
        query = query.where(Task.project_id == project_id)
    if due_from is not None:
        query = query.where(Task.due_on >= due_from)
    if due_to is not None:
        query = query.where(Task.due_on <= due_to)
    return db.scalars(query.limit(limit).offset(offset)).all()


@router.get("/counts", response_model=TaskCounts)
def count_tasks(db: Db):
    """Open tasks in each view."""
    filters = view_filters()

    def count(*where) -> int:
        return db.scalar(select(func.count()).select_from(Task).where(*where))

    return TaskCounts(
        all=count(*filters[None], Task.completed_at.is_(None)),
        today=count(*filters["today"]),
        upcoming=count(*filters["upcoming"]),
        overdue=count(*filters["overdue"]),
    )


@router.post("", response_model=TaskOut, status_code=201)
def create_task(body: TaskCreate, db: Db):
    task = Task(**body.model_dump(exclude={"tags"}), tags=find_or_make_tags(db, body.tags))
    check_due_date(task)
    check_project(db, task)
    if task.repeat is not None:
        task.repeat_anchor = task.due_on
    db.add(task)
    db.commit()
    return task


@router.post("/{task_id}/subtasks", response_model=SubtaskOut, status_code=201)
def create_subtask(body: SubtaskCreate, task: FoundTask, db: Db):
    if task.parent_id is not None:
        raise HTTPException(400, "A subtask can't have subtasks")
    subtask = Task(title=body.title, parent_id=task.id)
    db.add(subtask)
    db.commit()
    return subtask


@router.patch("/{task_id}", response_model=TaskOut)
def update_task(body: TaskUpdate, task: FoundTask, db: Db):
    if task.parent_id is not None and body.model_fields_set - {"title", "completed"}:
        raise HTTPException(400, "A subtask only has a title and can be completed")
    if body.title is not None:
        task.title = body.title
    if body.completed is False and task.completed_at is not None:
        task.completed_at = None
        take_back_next(db, task)
    # Null clears these, so only a field that was sent counts.
    if "project_id" in body.model_fields_set and body.project_id != task.project_id:
        task.milestone_id = None
    rhythm = (task.due_on, task.repeat)
    for field in body.model_fields_set & {"due_on", "due_time", "priority", "repeat", "project_id", "milestone_id"}:
        setattr(task, field, getattr(body, field))
    if task.due_on is None and "due_time" not in body.model_fields_set:
        task.due_time = None
    if task.due_on is None and "repeat" not in body.model_fields_set:
        task.repeat = None
    check_due_date(task)
    check_project(db, task)
    if (task.due_on, task.repeat) != rhythm:
        task.repeat_anchor = task.due_on
    if body.tags is not None:
        task.tags = find_or_make_tags(db, body.tags)
        delete_unused_tags(db)
    # Last, so that the next one copies the changes sent along.
    if body.completed and task.completed_at is None:
        task.completed_at = utcnow()
        if task.repeat is not None:
            add_next(db, task)
    db.commit()
    return task


@router.delete("/{task_id}", status_code=204)
def delete_task(task: FoundTask, db: Db):
    """Deletes its subtasks too."""
    db.delete(task)
    delete_unused_tags(db)
    db.commit()


@tags_router.get("", response_model=list[TagOut])
def list_tags(db: Db):
    """Every tag in use, by name."""
    open_tasks = func.count(Task.id).filter(Task.completed_at.is_(None))
    query = select(Tag.name, open_tasks.label("open_tasks")).join(Task.tags).group_by(Tag.id).order_by(Tag.name)
    return db.execute(query).mappings().all()
