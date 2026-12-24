from pydantic import BaseModel

from app.models.enums import TaskStatus, UserRole


class StatusCount(BaseModel):
    status: TaskStatus
    count: int


class EmployeeTaskCount(BaseModel):
    user_id: int
    full_name: str
    email: str
    role: UserRole
    total_tasks: int
    todo: int
    in_progress: int
    done: int


class DashboardSummaryResponse(BaseModel):
    total_projects: int
    total_tasks: int
    unassigned_tasks: int
    tasks_by_status: dict[str, int]
    status_breakdown: list[StatusCount]
    employee_distribution: list[EmployeeTaskCount]
