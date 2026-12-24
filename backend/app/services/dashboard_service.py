from sqlalchemy.orm import Session

from app.models.enums import TaskStatus
from app.repositories.dashboard_repository import DashboardRepository
from app.schemas.dashboard import (
    DashboardSummaryResponse,
    EmployeeTaskCount,
    StatusCount,
)


class DashboardService:
    def __init__(self, db: Session) -> None:
        self.repo = DashboardRepository(db)

    def get_summary(self, *, organization_id: int) -> DashboardSummaryResponse:
        total_projects = self.repo.get_project_count(organization_id)
        unassigned_tasks = self.repo.get_unassigned_task_count(organization_id)
        tasks_by_status = self.repo.get_task_counts_by_status(organization_id)
        total_tasks = sum(tasks_by_status.values())
        employee_rows = self.repo.get_employee_task_distribution(organization_id)

        return DashboardSummaryResponse(
            total_projects=total_projects,
            total_tasks=total_tasks,
            unassigned_tasks=unassigned_tasks,
            tasks_by_status=tasks_by_status,
            status_breakdown=[
                StatusCount(status=task_status, count=tasks_by_status[task_status.value])
                for task_status in TaskStatus
            ],
            employee_distribution=[EmployeeTaskCount(**row) for row in employee_rows],
        )
