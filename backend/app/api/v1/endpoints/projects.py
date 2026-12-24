from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin, require_manager_or_admin
from app.db.session import get_db
from app.models.enums import ProjectStatus
from app.models.user import User
from app.schemas.project import (
    ProjectCreate,
    ProjectDetailResponse,
    ProjectResponse,
    ProjectUpdate,
)
from app.services.project_service import ProjectService

router = APIRouter()


@router.get("", response_model=list[ProjectResponse])
def list_projects(
    status_filter: ProjectStatus | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[ProjectResponse]:
    return ProjectService(db).list_projects(
        organization_id=current_user.organization_id,
        status_filter=status_filter,
    )


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> ProjectResponse:
    return ProjectService(db).create_project(payload, current_user=current_user)


@router.get("/{project_id}", response_model=ProjectDetailResponse)
def get_project_detail(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectDetailResponse:
    return ProjectService(db).get_project_detail(
        project_id,
        organization_id=current_user.organization_id,
    )


@router.patch("/{project_id}", response_model=ProjectResponse)
def update_project(
    project_id: int,
    payload: ProjectUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> ProjectResponse:
    return ProjectService(db).update_project(
        project_id,
        payload,
        organization_id=current_user.organization_id,
    )


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> Response:
    ProjectService(db).delete_project(
        project_id,
        organization_id=current_user.organization_id,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
