from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.schemas.user import UserSummary


class CommentCreate(BaseModel):
    body: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)
    ]
    parent_id: int | None = Field(default=None, ge=1, description="The comment to answer")


class CommentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    parent_id: int | None
    body: str
    is_deleted: bool
    author: UserSummary | None
    created_at: datetime
