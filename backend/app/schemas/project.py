from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import ProjectStatus
from app.schemas.task import TaskResponse
from app.schemas.user import UserSummary


class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    description: str | None = None
    status: ProjectStatus = ProjectStatus.ACTIVE
    owner_id: int | None = None


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    description: str | None = None
    status: ProjectStatus | None = None
    owner_id: int | None = None


class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None
    status: ProjectStatus
    owner_id: int | None
    owner: UserSummary | None = None
    task_count: int = 0
    created_at: datetime
    updated_at: datetime


class ProjectDetailResponse(ProjectResponse):
    status_counts: dict[str, int] = Field(default_factory=dict)
    tasks: list[TaskResponse] = Field(default_factory=list)
