from pydantic import BaseModel

from app.models.enums import UserRole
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
