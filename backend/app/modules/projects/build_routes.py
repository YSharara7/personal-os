"""A project's parts list and build log."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Body, Depends, HTTPException, Response

from app.modules.projects.models import LogEntry, Part, Photo
from app.modules.projects.routes import Db, FoundProject
from app.modules.projects.schemas import (
    LogEntryCreate,
    LogEntryOut,
    LogEntryUpdate,
    PartCreate,
    PartOut,
    PartUpdate,
)

router = APIRouter(tags=["projects"])

MAX_PHOTO_BYTES = 5_000_000


def get_part(part_id: uuid.UUID, db: Db) -> Part:
    part = db.get(Part, part_id)
    if part is None:
        raise HTTPException(404, "Part not found")
    return part


def get_log_entry(log_entry_id: uuid.UUID, db: Db) -> LogEntry:
    entry = db.get(LogEntry, log_entry_id)
    if entry is None:
        raise HTTPException(404, "Log entry not found")
    return entry


def get_photo(photo_id: uuid.UUID, db: Db) -> Photo:
    photo = db.get(Photo, photo_id)
    if photo is None:
        raise HTTPException(404, "Photo not found")
    return photo


FoundPart = Annotated[Part, Depends(get_part)]
FoundLogEntry = Annotated[LogEntry, Depends(get_log_entry)]
FoundPhoto = Annotated[Photo, Depends(get_photo)]


@router.post("/projects/{project_id}/parts", response_model=PartOut, status_code=201)
def create_part(body: PartCreate, project: FoundProject, db: Db):
    part = Part(name=body.name, project_id=project.id)
    db.add(part)
    db.commit()
    return part


@router.patch("/parts/{part_id}", response_model=PartOut)
def update_part(body: PartUpdate, part: FoundPart, db: Db):
    for field, value in body.model_dump(exclude_unset=True).items():
        # Only the price can be cleared.
        if value is not None or field == "unit_price_cents":
            setattr(part, field, value)
    db.commit()
    return part


@router.delete("/parts/{part_id}", status_code=204)
def delete_part(part: FoundPart, db: Db):
    db.delete(part)
    db.commit()


@router.post("/projects/{project_id}/log-entries", response_model=LogEntryOut, status_code=201)
def create_log_entry(body: LogEntryCreate, project: FoundProject, db: Db):
    entry = LogEntry(**body.model_dump(), project_id=project.id)
    db.add(entry)
    db.commit()
    return entry


@router.patch("/log-entries/{log_entry_id}", response_model=LogEntryOut)
def update_log_entry(body: LogEntryUpdate, entry: FoundLogEntry, db: Db):
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(entry, field, value)
    db.commit()
    return entry


@router.delete("/log-entries/{log_entry_id}", status_code=204)
def delete_log_entry(entry: FoundLogEntry, db: Db):
    """Deletes its photos too."""
    db.delete(entry)
    db.commit()


@router.post("/log-entries/{log_entry_id}/photos", response_model=LogEntryOut, status_code=201)
def add_photo(data: Annotated[bytes, Body(media_type="image/jpeg")], entry: FoundLogEntry, db: Db):
    """The body is the JPEG file itself. The interface converts and shrinks photos before sending them."""
    if not data.startswith(b"\xff\xd8\xff"):
        raise HTTPException(400, "The photo must be a JPEG image")
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(413, "The photo is too large")
    db.add(Photo(data=data, log_entry_id=entry.id))
    db.commit()
    return entry


@router.get("/photos/{photo_id}")
def read_photo(photo: FoundPhoto):
    # no-store keeps private photos out of the browser's cache on disk.
    return Response(photo.data, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


@router.delete("/photos/{photo_id}", status_code=204)
def delete_photo(photo: FoundPhoto, db: Db):
    db.delete(photo)
    db.commit()
