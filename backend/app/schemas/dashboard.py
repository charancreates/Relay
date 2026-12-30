from datetime import date
from typing import Literal

from pydantic import BaseModel

from app.models.enums import TaskPriority, TaskStatus, UserRole
from app.schemas.project import ProjectResponse


class EmployeeTaskCount(BaseModel):
    user_id: int
    full_name: str
    email: str
    role: UserRole
    is_active: bool
    total_tasks: int
    todo: int
    in_progress: int
    review: int
    done: int


class DashboardSummaryResponse(BaseModel):
    total_projects: int
    total_tasks: int
    unassigned_tasks: int
    overdue_tasks: int
    total_estimated_hours: float = 0.0
    remaining_estimated_hours: float = 0.0
    tasks_by_status: dict[str, int]
    employee_distribution: list[EmployeeTaskCount]
    recent_projects: list[ProjectResponse]


LoadStatus = Literal["free", "moderate", "busy"]


class WorkloadTaskItem(BaseModel):
    id: int
    title: str
    status: TaskStatus
    priority: TaskPriority
    due_date: date | None
    estimated_hours: float | None = None
    project_id: int
    project_name: str
    is_overdue: bool = False


class WorkloadMember(BaseModel):
    user_id: int
    full_name: str
    email: str
    role: UserRole
    is_active: bool
    todo: int
    in_progress: int
    review: int
    done: int
    active_tasks: int
    overdue_tasks: int
    estimated_hours_remaining: float
    load_status: LoadStatus
    project_ids: list[int]
    active_task_items: list[WorkloadTaskItem]


class WorkloadProject(BaseModel):
    id: int
    name: str
    active_task_count: int
    member_ids: list[int]


class TeamWorkloadResponse(BaseModel):
    availability_counts: dict[str, int]
    members: list[WorkloadMember]
    projects: list[WorkloadProject]
    unassigned_tasks: list[WorkloadTaskItem]
