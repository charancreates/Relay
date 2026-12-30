from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import IssueSeverity, IssueStatus, TaskActivityAction
from app.schemas.common import TaskTitleStr
from app.schemas.user import UserSummary


class IssueCreate(BaseModel):
    project_id: int = Field(..., ge=1)
    title: TaskTitleStr
    description: str | None = Field(default=None, max_length=5000)
    severity: IssueSeverity = IssueSeverity.MEDIUM
    assignee_id: int | None = Field(default=None, ge=1)
    task_id: int | None = Field(default=None, ge=1)


class IssueUpdate(BaseModel):
    title: TaskTitleStr | None = None
    description: str | None = Field(default=None, max_length=5000)
    severity: IssueSeverity | None = None
    status: IssueStatus | None = None
    assignee_id: int | None = Field(default=None, ge=1)
    task_id: int | None = Field(default=None, ge=1)

    @field_validator("title", "severity", "status", mode="before")
    @classmethod
    def reject_explicit_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("Field cannot be null")
        return value


class IssueTaskSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str


class IssueResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    project_is_archived: bool
    title: str
    description: str | None
    severity: IssueSeverity
    status: IssueStatus
    reporter: UserSummary | None
    assignee: UserSummary | None
    task: IssueTaskSummary | None
    created_at: datetime
    updated_at: datetime


class IssueActivityResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    action: TaskActivityAction
    field_name: str | None
    old_value: str | None
    new_value: str | None
    actor: UserSummary | None
    created_at: datetime
