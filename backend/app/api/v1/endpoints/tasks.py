from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_manager_or_admin
from app.db.session import get_db
from app.models.enums import SortOrder, TaskPriority, TaskSortBy, TaskStatus
from app.models.task import Task
from app.models.task_activity import TaskActivity
from app.models.task_comment import TaskComment
from app.models.user import User
from app.schemas.comment import CommentCreate, CommentResponse
from app.schemas.common import PaginatedResponse
from app.schemas.task import (
    TaskActivityResponse,
    TaskCreate,
    TaskMove,
    TaskResponse,
    TaskStatusUpdate,
    TaskUpdate,
)
from app.services.task_comment_service import TaskCommentService
from app.services.task_service import TaskService

router = APIRouter()


@router.get("", response_model=PaginatedResponse[TaskResponse])
def list_tasks(
    project_id: int | None = Query(default=None, ge=1),
    status_filter: TaskStatus | None = Query(default=None, alias="status"),
    priority_filter: TaskPriority | None = Query(default=None, alias="priority"),
    assignee_id: int | None = Query(default=None, ge=1),
    unassigned: bool = Query(default=False),
    search: str | None = Query(default=None, max_length=200),
    sort_by: TaskSortBy = Query(default=TaskSortBy.CREATED_AT),
    sort_order: SortOrder = Query(default=SortOrder.DESC),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PaginatedResponse[TaskResponse]:
    return TaskService(db).list_tasks(
        organization_id=current_user.organization_id,
        project_id=project_id,
        status_filter=status_filter,
        priority_filter=priority_filter,
        assignee_id=assignee_id,
        unassigned=unassigned,
        search=search,
        sort_by=sort_by,
        sort_order=sort_order,
        limit=limit,
        offset=offset,
    )


@router.post("", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> Task:
    return TaskService(db).create_task(payload, current_user=current_user)


@router.get("/{task_id}", response_model=TaskResponse)
def get_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Task:
    return TaskService(db).get_task(task_id, organization_id=current_user.organization_id)


@router.get("/{task_id}/activity", response_model=list[TaskActivityResponse])
def get_task_activity(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[TaskActivity]:
    return TaskService(db).list_activity(task_id, organization_id=current_user.organization_id)


@router.patch("/{task_id}", response_model=TaskResponse)
def update_task(
    task_id: int,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> Task:
    return TaskService(db).update_task(task_id, payload, current_user=current_user)


@router.patch("/{task_id}/status", response_model=TaskResponse)
def update_task_status(
    task_id: int,
    payload: TaskStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Task:
    return TaskService(db).update_task_status(task_id, payload, current_user=current_user)


@router.patch("/{task_id}/move", response_model=TaskResponse)
def move_task(
    task_id: int,
    payload: TaskMove,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Task:
    return TaskService(db).move_task(task_id, payload, current_user=current_user)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> Response:
    TaskService(db).delete_task(task_id, organization_id=current_user.organization_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{task_id}/comments", response_model=list[CommentResponse])
def list_task_comments(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[TaskComment]:
    return TaskCommentService(db).list_comments(
        task_id, organization_id=current_user.organization_id
    )


@router.post(
    "/{task_id}/comments",
    response_model=CommentResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_task_comment(
    task_id: int,
    payload: CommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TaskComment:
    return TaskCommentService(db).add_comment(task_id, payload.body, current_user=current_user)


@router.delete("/{task_id}/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task_comment(
    task_id: int,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    TaskCommentService(db).delete_comment(task_id, comment_id, current_user=current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
