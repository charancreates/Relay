from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin, require_manager_or_admin
from app.db.session import get_db
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.user import (
    PasswordReset,
    TeamMemberCreate,
    TeamMemberResponse,
    TeamMemberUpdate,
)
from app.services.team_service import TeamService

router = APIRouter()


@router.get("", response_model=PaginatedResponse[TeamMemberResponse])
def list_users(
    active_only: bool = Query(default=False),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PaginatedResponse[TeamMemberResponse]:
    return TeamService(db).list_members(
        organization_id=current_user.organization_id,
        active_only=active_only,
        limit=limit,
        offset=offset,
    )


@router.post("", response_model=TeamMemberResponse, status_code=status.HTTP_201_CREATED)
def add_team_member(
    payload: TeamMemberCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> User:
    return TeamService(db).add_member(payload, current_user=current_user)


@router.patch("/{member_id}", response_model=TeamMemberResponse)
def update_team_member(
    member_id: int,
    payload: TeamMemberUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> User:
    return TeamService(db).update_member(member_id, payload, current_user=current_user)


@router.post("/{member_id}/password", status_code=status.HTTP_204_NO_CONTENT)
def reset_member_password(
    member_id: int,
    payload: PasswordReset,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> Response:
    TeamService(db).reset_password(member_id, payload.password, current_user=current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_team_member(
    member_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> Response:
    TeamService(db).remove_member(member_id, current_user=current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
