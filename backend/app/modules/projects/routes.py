import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, defer, selectinload

from app.core.db import get_session, utcnow
from app.modules.projects.models import Milestone, Project
from app.modules.projects.schemas import (
    DeadlineOut,
    MilestoneCreate,
    MilestoneOut,
    MilestoneUpdate,
    ProjectCreate,
    ProjectDetail,
    ProjectOut,
    ProjectUpdate,
)
from app.modules.tasks.models import Task

router = APIRouter(prefix="/projects", tags=["projects"])
milestones_router = APIRouter(prefix="/milestones", tags=["projects"])
Db = Annotated[Session, Depends(get_session)]


def get_project(project_id: uuid.UUID, db: Db) -> Project:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(404, "Project not found")
    return project


def get_milestone(milestone_id: uuid.UUID, db: Db) -> Milestone:
    milestone = db.get(Milestone, milestone_id)
    if milestone is None:
        raise HTTPException(404, "Milestone not found")
    return milestone


FoundProject = Annotated[Project, Depends(get_project)]
FoundMilestone = Annotated[Milestone, Depends(get_milestone)]


def task_counts(db: Session) -> dict[uuid.UUID, dict[str, int]]:
    done = func.count(Task.completed_at)
    query = select(Task.project_id, func.count() - done, done).where(Task.project_id.is_not(None))
    rows = db.execute(query.group_by(Task.project_id))
    return {project_id: {"open_tasks": open_tasks, "done_tasks": done_tasks} for project_id, open_tasks, done_tasks in rows}


def detail(db: Session, project: Project) -> ProjectDetail:
    return ProjectDetail.model_validate(project).model_copy(update=task_counts(db).get(project.id, {}))


@router.get("", response_model=list[ProjectOut])
def list_projects(db: Db):
    """Newest first. Not paged: one person has few projects."""
    counts = task_counts(db)
    query = select(Project).options(defer(Project.notes), selectinload(Project.milestones))
    projects = db.scalars(query.order_by(Project.created_at.desc(), Project.id))
    return [ProjectOut.model_validate(p).model_copy(update=counts.get(p.id, {})) for p in projects]


# Above /{project_id}, which would otherwise match first.
@router.get("/deadlines", response_model=list[DeadlineOut])
def list_deadlines(due_from: date, due_to: date, db: Db):
    """Those of finished projects are left out."""
    found = []
    query = select(Project).where(Project.status != "done").options(defer(Project.notes), selectinload(Project.milestones))
    for project in db.scalars(query):
        dated = [(m.id, m.title, m.due_on, m.completed_at is not None) for m in project.milestones]
        dated.append((project.id, "Last day" if project.kind == "class" else "Deadline", project.deadline, False))
        found += [
            DeadlineOut(
                id=id, project_id=project.id, project_name=project.name, kind=project.kind, title=title, due_on=due_on, completed=completed
            )
            for id, title, due_on, completed in dated
            if due_on is not None and due_from <= due_on <= due_to
        ]
    return sorted(found, key=lambda deadline: (deadline.due_on, deadline.completed, deadline.title))


@router.post("", response_model=ProjectDetail, status_code=201)
def create_project(body: ProjectCreate, db: Db):
    project = Project(**body.model_dump(), summary="", status="active" if body.kind == "class" else "planning", notes=[])
    db.add(project)
    db.commit()
    return detail(db, project)


@router.get("/{project_id}", response_model=ProjectDetail)
def read_project(project: FoundProject, db: Db):
    return detail(db, project)


@router.patch("/{project_id}", response_model=ProjectDetail)
def update_project(body: ProjectUpdate, project: FoundProject, db: Db):
    for field, value in body.model_dump(exclude_unset=True).items():
        # Only dates and times can be cleared.
        if value is not None or field in ("deadline", "starts_at", "ends_at"):
            setattr(project, field, value)
    db.commit()
    return detail(db, project)


@router.delete("/{project_id}", status_code=204)
def delete_project(project: FoundProject, db: Db):
    """Deletes its milestones and notes. Its tasks stay, without a project."""
    db.delete(project)
    db.commit()


@router.post("/{project_id}/milestones", response_model=MilestoneOut, status_code=201)
def create_milestone(body: MilestoneCreate, project: FoundProject, db: Db):
    milestone = Milestone(**body.model_dump(), project_id=project.id)
    db.add(milestone)
    db.commit()
    return milestone


@milestones_router.patch("/{milestone_id}", response_model=MilestoneOut)
def update_milestone(body: MilestoneUpdate, milestone: FoundMilestone, db: Db):
    if body.title is not None:
        milestone.title = body.title
    if "due_on" in body.model_fields_set:
        milestone.due_on = body.due_on
    if body.completed is False:
        milestone.completed_at = None
    elif body.completed and milestone.completed_at is None:
        milestone.completed_at = utcnow()
    db.commit()
    return milestone


@milestones_router.delete("/{milestone_id}", status_code=204)
def delete_milestone(milestone: FoundMilestone, db: Db):
    """Its tasks stay in the project."""
    db.delete(milestone)
    db.commit()
