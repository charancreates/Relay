from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog
from app.models.enums import AuditCategory, TaskActivityAction
from app.models.user import User
from app.repositories.audit_log_repository import AuditLogRepository
from app.schemas.audit_log import AuditLogResponse
from app.schemas.common import PaginatedResponse


def describe_change(
    subject: str,
    action: TaskActivityAction,
    *,
    field_name: str | None = None,
    old_value: str | None = None,
    new_value: str | None = None,
) -> str:
    """Put one entry of a task's or an issue's history into words."""
    if action == TaskActivityAction.CREATED:
        return f"created {subject}"
    if action == TaskActivityAction.ASSIGNED:
        return f"assigned {subject} to {new_value}"
    if action == TaskActivityAction.UNASSIGNED:
        return f"unassigned {old_value} from {subject}"
    if action == TaskActivityAction.STATUS_CHANGED:
        old, new = (str(value).replace("_", " ") for value in (old_value, new_value))
        return f"moved {subject} from {old} to {new}"
    field = str(field_name).replace("_", " ")
    if field_name == "description":
        # Too long to repeat here.
        return f"changed the description of {subject}"
    return f"changed the {field} of {subject} from {old_value or 'none'} to {new_value or 'none'}"


class AuditLogService:
    def __init__(self, db: Session) -> None:
        self.logs = AuditLogRepository(db)

    def record(
        self,
        actor: User,
        category: AuditCategory,
        message: str,
        *,
        project_id: int | None = None,
    ) -> None:
        """Add an entry. The message follows the person's name, as in "Ada" + "deleted ...".

        Call this inside the transaction of the change it reports, so both are saved
        or neither is.
        """
        self.logs.add(
            AuditLog(
                organization_id=actor.organization_id,
                actor_id=actor.id,
                actor_name=actor.full_name,
                category=category,
                message=message,
                project_id=project_id,
            )
        )

    def list_logs(
        self,
        *,
        organization_id: int,
        category: AuditCategory | None,
        actor_id: int | None,
        limit: int,
        offset: int,
    ) -> PaginatedResponse[AuditLogResponse]:
        items, total = self.logs.list_for_org(
            organization_id, category=category, actor_id=actor_id, limit=limit, offset=offset
        )
        return PaginatedResponse(
            items=[AuditLogResponse.model_validate(item) for item in items],
            total=total,
            limit=limit,
            offset=offset,
        )
