from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.schemas.user import UserSummary


class AttachmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    task_id: int | None
    file_name: str
    content_type: str
    size_bytes: int
    uploaded_by: UserSummary | None
    created_at: datetime
