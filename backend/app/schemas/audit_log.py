from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.enums import AuditCategory


class AuditLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    actor_id: int | None
    actor_name: str
    category: AuditCategory
    message: str
    project_id: int | None
    created_at: datetime
