from fastapi import APIRouter, HTTPException, Request

from app.modules.backups import service
from app.modules.backups.schemas import BackupOut, BackupStatus, NewPassword, RestoreRequest

router = APIRouter(prefix="/backups", tags=["backups"])


@router.get("", response_model=BackupStatus)
def get_status(request: Request):
    try:
        return BackupStatus(
            password_set=service.stored_key() is not None,
            folder=str(service.backup_folder()),
            onedrive_signed_in=service.onedrive_signed_in(),
            error=request.app.state.backup_error,
            backups=[BackupOut(name=path.name, created_at=created) for created, path in service.list_backups()],
        )
    except service.BackupError as e:
        raise HTTPException(400, str(e)) from e


@router.post("", response_model=BackupStatus, status_code=201)
def create_backup(request: Request):
    try:
        service.back_up(request.app)
    except service.BackupError as e:
        raise HTTPException(400, str(e)) from e
    return get_status(request)


@router.put("/password", response_model=BackupStatus)
def set_password(body: NewPassword, request: Request):
    """Used for new backups only; older ones still need the password they were made with."""
    service.set_password(body.password)
    return create_backup(request)


@router.post("/{name}/restore", status_code=204)
def restore(name: str, body: RestoreRequest, request: Request):
    """Replaces all current data, after saving a copy of it in the data folder."""
    try:
        service.restore(request.app.state.engine, name, body.password)
    except service.BackupError as e:
        raise HTTPException(400, str(e)) from e
