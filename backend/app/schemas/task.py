from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import TaskActivityAction, TaskPriority, TaskStatus
from app.schemas.common import TaskTitleStr
from app.schemas.user import UserSummary


class TaskCreate(BaseModel):
    title: TaskTitleStr
    description: str | None = Field(default=None, max_length=5000)
    status: TaskStatus = TaskStatus.TODO
    priority: TaskPriority = TaskPriority.MEDIUM
    due_date: date | None = None
    estimated_hours: float | None = Field(default=None, gt=0, le=1000)
    project_id: int = Field(..., ge=1)
    assignee_id: int | None = Field(default=None, ge=1)


class TaskUpdate(BaseModel):
    title: TaskTitleStr | None = None
    description: str | None = Field(default=None, max_length=5000)
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    due_date: date | None = None
    estimated_hours: float | None = Field(default=None, gt=0, le=1000)
    assignee_id: int | None = Field(default=None, ge=1)

    @field_validator("title", "status", "priority", mode="before")
    @classmethod
    def reject_explicit_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("Field cannot be null")
        return value


class TaskStatusUpdate(BaseModel):
    status: TaskStatus


class TaskMove(BaseModel):
    status: TaskStatus
    before_task_id: int | None = Field(
        default=None,
        ge=1,
        description="Place the task above this one. Leave empty for the end of the column.",
    )


class TaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str | None
    status: TaskStatus
    position: int
    priority: TaskPriority
    due_date: date | None
    estimated_hours: float | None = None
    project_id: int
    project_is_archived: bool
    assignee_id: int | None
    assignee: UserSummary | None = None
    created_at: datetime
    updated_at: datetime


class TaskActivityResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    task_id: int
    action: TaskActivityAction
    field_name: str | None
    old_value: str | None
    new_value: str | None
    actor: UserSummary | None = None
    created_at: datetime
