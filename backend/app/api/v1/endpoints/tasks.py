from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_manager_or_admin
from app.db.session import get_db
from app.models.enums import TaskStatus
from app.models.task import Task
from app.models.user import User
from app.repositories.task_repository import SortBy, SortOrder
from app.schemas.task import TaskCreate, TaskResponse, TaskStatusUpdate, TaskUpdate
from app.services.task_service import TaskService

router = APIRouter()


@router.get("", response_model=list[TaskResponse])
def list_tasks(
    project_id: int | None = Query(default=None, ge=1),
    status_filter: TaskStatus | None = Query(default=None, alias="status"),
    assignee_id: int | None = Query(default=None, ge=1),
    unassigned: bool = Query(default=False),
    search: str | None = Query(default=None, min_length=1, max_length=200),
    sort_by: SortBy = Query(default="created_at"),
    sort_order: SortOrder = Query(default="desc"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[Task]:
    return TaskService(db).list_tasks(
        organization_id=current_user.organization_id,
        project_id=project_id,
        status_filter=status_filter,
        assignee_id=assignee_id,
        unassigned=unassigned,
        search=search,
        sort_by=sort_by,
        sort_order=sort_order,
    )


@router.post("", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> Task:
    return TaskService(db).create_task(payload, organization_id=current_user.organization_id)


@router.get("/{task_id}", response_model=TaskResponse)
def get_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Task:
    return TaskService(db).get_task(task_id, organization_id=current_user.organization_id)


@router.patch("/{task_id}", response_model=TaskResponse)
def update_task(
    task_id: int,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> Task:
    return TaskService(db).update_task(
        task_id,
        payload,
        organization_id=current_user.organization_id,
    )


@router.patch("/{task_id}/status", response_model=TaskResponse)
def update_task_status(
    task_id: int,
    payload: TaskStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Task:
    return TaskService(db).update_task_status(task_id, payload, current_user=current_user)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> Response:
    TaskService(db).delete_task(task_id, organization_id=current_user.organization_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
