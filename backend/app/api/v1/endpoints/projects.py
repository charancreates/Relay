from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin, require_manager_or_admin
from app.db.session import get_db
from app.models.enums import ProjectStatus, TaskPriority
from app.models.task import Task
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.project import ProjectCreate, ProjectResponse, ProjectUpdate
from app.schemas.project_member import ProjectMemberCreate, ProjectMemberResponse
from app.schemas.task import TaskResponse
from app.services.project_member_service import ProjectMemberService
from app.services.project_service import ProjectService
from app.services.task_service import TaskService

router = APIRouter()


@router.get("", response_model=PaginatedResponse[ProjectResponse])
def list_projects(
    status_filter: ProjectStatus | None = Query(default=None, alias="status"),
    include_archived: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PaginatedResponse[ProjectResponse]:
    return ProjectService(db).list_projects(
        organization_id=current_user.organization_id,
        status_filter=status_filter,
        include_archived=include_archived,
        limit=limit,
        offset=offset,
    )


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> ProjectResponse:
    return ProjectService(db).create_project(payload, current_user=current_user)


@router.get("/{project_id}", response_model=ProjectResponse)
def get_project_detail(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectResponse:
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


@router.post("/{project_id}/archive", response_model=ProjectResponse)
def archive_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> ProjectResponse:
    return ProjectService(db).archive_project(project_id, current_user=current_user)


@router.post("/{project_id}/restore", response_model=ProjectResponse)
def restore_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> ProjectResponse:
    return ProjectService(db).restore_project(
        project_id,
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


@router.get("/{project_id}/board", response_model=list[TaskResponse])
def get_project_board(
    project_id: int,
    priority_filter: TaskPriority | None = Query(default=None, alias="priority"),
    assignee_id: int | None = Query(default=None, ge=1),
    unassigned: bool = Query(default=False),
    search: str | None = Query(default=None, max_length=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[Task]:
    return TaskService(db).list_board(
        project_id,
        organization_id=current_user.organization_id,
        priority_filter=priority_filter,
        assignee_id=assignee_id,
        unassigned=unassigned,
        search=search,
    )


@router.get("/{project_id}/members", response_model=list[ProjectMemberResponse])
def list_project_members(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[ProjectMemberResponse]:
    return ProjectMemberService(db).list_members(
        project_id,
        organization_id=current_user.organization_id,
    )


@router.post(
    "/{project_id}/members",
    response_model=list[ProjectMemberResponse],
    status_code=status.HTTP_201_CREATED,
)
def add_project_member(
    project_id: int,
    payload: ProjectMemberCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> list[ProjectMemberResponse]:
    return ProjectMemberService(db).add_member(
        project_id,
        payload.user_id,
        organization_id=current_user.organization_id,
    )


@router.delete("/{project_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_project_member(
    project_id: int,
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> Response:
    ProjectMemberService(db).remove_member(
        project_id,
        user_id,
        organization_id=current_user.organization_id,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
