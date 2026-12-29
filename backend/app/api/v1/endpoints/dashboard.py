from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_manager_or_admin
from app.db.session import get_db
from app.models.user import User
from app.schemas.dashboard import DashboardSummaryResponse, TeamWorkloadResponse
from app.services.dashboard_service import DashboardService

router = APIRouter()


@router.get("", response_model=DashboardSummaryResponse)
def get_dashboard_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DashboardSummaryResponse:
    return DashboardService(db).get_summary(organization_id=current_user.organization_id)


@router.get("/workload", response_model=TeamWorkloadResponse)
def get_team_workload(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
) -> TeamWorkloadResponse:
    return DashboardService(db).get_workload(organization_id=current_user.organization_id)
