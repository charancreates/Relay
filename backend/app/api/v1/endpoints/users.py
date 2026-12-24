from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin, require_manager_or_admin
from app.db.session import get_db
from app.models.user import User
from app.schemas.user import TeamMemberCreate, TeamMemberResponse, TeamMemberUpdate
from app.services.team_service import TeamService

router = APIRouter()


@router.get("", response_model=list[TeamMemberResponse])
def list_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[User]:
    return TeamService(db).list_members(
        organization_id=current_user.organization_id,
        active_only=False,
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


@router.delete("/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_team_member(
    member_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> Response:
    TeamService(db).remove_member(member_id, current_user=current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
