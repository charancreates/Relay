from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.user import UserSummary


class ProjectMemberCreate(BaseModel):
    user_id: int = Field(..., ge=1)


class ProjectMemberResponse(BaseModel):
    user: UserSummary
    is_owner: bool
    added_at: datetime
