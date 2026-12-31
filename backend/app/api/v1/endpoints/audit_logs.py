from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.db.session import get_db
from app.models.enums import AuditCategory
from app.models.user import User
from app.schemas.audit_log import AuditLogResponse
from app.schemas.common import PaginatedResponse
from app.services.audit_log_service import AuditLogService

router = APIRouter()


@router.get("", response_model=PaginatedResponse[AuditLogResponse])
def list_audit_logs(
    category: AuditCategory | None = Query(default=None),
    actor_id: int | None = Query(default=None, ge=1),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> PaginatedResponse[AuditLogResponse]:
    return AuditLogService(db).list_logs(
        organization_id=current_user.organization_id,
        category=category,
        actor_id=actor_id,
        limit=limit,
        offset=offset,
    )
