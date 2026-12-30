from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.db.session import get_db
from app.models.enums import IssueSeverity, IssueStatus
from app.models.issue import Issue, IssueActivity, IssueComment
from app.models.user import User
from app.schemas.comment import CommentCreate, CommentResponse
from app.schemas.common import PaginatedResponse
from app.schemas.issue import IssueActivityResponse, IssueCreate, IssueResponse, IssueUpdate
from app.services.issue_service import IssueService

router = APIRouter()


@router.get("", response_model=PaginatedResponse[IssueResponse])
def list_issues(
    project_id: int | None = Query(default=None, ge=1),
    status_filter: IssueStatus | None = Query(default=None, alias="status"),
    severity: IssueSeverity | None = Query(default=None),
    assignee_id: int | None = Query(default=None, ge=1),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PaginatedResponse[IssueResponse]:
    return IssueService(db).list_issues(
        organization_id=current_user.organization_id,
        project_id=project_id,
        status=status_filter,
        severity=severity,
        assignee_id=assignee_id,
        limit=limit,
        offset=offset,
    )


@router.post("", response_model=IssueResponse, status_code=status.HTTP_201_CREATED)
def create_issue(
    payload: IssueCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Issue:
    return IssueService(db).create_issue(payload, current_user=current_user)


@router.get("/{issue_id}", response_model=IssueResponse)
def get_issue(
    issue_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Issue:
    return IssueService(db).get_issue(issue_id, organization_id=current_user.organization_id)


@router.patch("/{issue_id}", response_model=IssueResponse)
def update_issue(
    issue_id: int,
    payload: IssueUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Issue:
    return IssueService(db).update_issue(issue_id, payload, current_user=current_user)


@router.delete("/{issue_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_issue(
    issue_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> Response:
    IssueService(db).delete_issue(issue_id, organization_id=current_user.organization_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{issue_id}/activity", response_model=list[IssueActivityResponse])
def get_issue_activity(
    issue_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[IssueActivity]:
    return IssueService(db).list_activity(
        issue_id, organization_id=current_user.organization_id
    )


@router.get("/{issue_id}/comments", response_model=list[CommentResponse])
def list_issue_comments(
    issue_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[IssueComment]:
    return IssueService(db).list_comments(
        issue_id, organization_id=current_user.organization_id
    )


@router.post(
    "/{issue_id}/comments",
    response_model=CommentResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_issue_comment(
    issue_id: int,
    payload: CommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> IssueComment:
    return IssueService(db).add_comment(issue_id, payload.body, current_user=current_user)


@router.delete("/{issue_id}/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_issue_comment(
    issue_id: int,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    IssueService(db).delete_comment(issue_id, comment_id, current_user=current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
