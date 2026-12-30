from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import ProjectStatus
from app.schemas.common import ProjectNameStr
from app.schemas.user import UserSummary


def _reject_archived(value: ProjectStatus | None) -> ProjectStatus | None:
    if value == ProjectStatus.ARCHIVED:
        raise ValueError("Use the archive action to archive a project")
    return value


class ProjectCreate(BaseModel):
    name: ProjectNameStr
    description: str | None = Field(default=None, max_length=5000)
    status: ProjectStatus = ProjectStatus.ACTIVE
    owner_id: int | None = Field(default=None, ge=1)

    _status_not_archived = field_validator("status")(_reject_archived)


class ProjectUpdate(BaseModel):
    name: ProjectNameStr | None = None
    description: str | None = Field(default=None, max_length=5000)
    status: ProjectStatus | None = None
    owner_id: int | None = Field(default=None, ge=1)

    @field_validator("name", "status", mode="before")
    @classmethod
    def reject_explicit_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("Field cannot be null")
        return value

    _status_not_archived = field_validator("status")(_reject_archived)


class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None
    status: ProjectStatus
    owner_id: int | None
    owner: UserSummary | None = None
    archived_at: datetime | None = None
    archived_by: UserSummary | None = None
    task_count: int = 0
    total_estimated_hours: float = 0.0
    remaining_estimated_hours: float = 0.0
    status_counts: dict[str, int] = Field(default_factory=dict)
    created_at: datetime
    updated_at: datetime
