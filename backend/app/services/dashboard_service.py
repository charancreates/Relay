from datetime import date

from sqlalchemy.orm import Session

from app.repositories.dashboard_repository import DashboardRepository
from app.repositories.project_repository import ProjectRepository
from app.schemas.dashboard import DashboardSummaryResponse, EmployeeTaskCount
from app.services.project_service import ProjectService


class DashboardService:
    def __init__(self, db: Session) -> None:
        self.repo = DashboardRepository(db)
        self.projects = ProjectRepository(db)

    def get_summary(self, *, organization_id: int) -> DashboardSummaryResponse:
        total_projects = self.repo.get_project_count(organization_id)
        aggregates = self.repo.get_task_aggregates(organization_id, today=date.today())
        employee_rows = self.repo.get_employee_task_distribution(organization_id)
        recent_rows, _ = self.projects.list_with_status_counts(
            organization_id=organization_id,
            limit=5,
            offset=0,
        )

        return DashboardSummaryResponse(
            total_projects=total_projects,
            total_tasks=aggregates.total_tasks,
            unassigned_tasks=aggregates.unassigned_tasks,
            overdue_tasks=aggregates.overdue_tasks,
            total_estimated_hours=aggregates.total_estimated_hours,
            remaining_estimated_hours=aggregates.remaining_estimated_hours,
            tasks_by_status=aggregates.tasks_by_status,
            employee_distribution=[
                EmployeeTaskCount(
                    user_id=row.user_id,
                    full_name=row.full_name,
                    email=row.email,
                    role=row.role,
                    is_active=row.is_active,
                    total_tasks=row.total_tasks,
                    todo=row.todo,
                    in_progress=row.in_progress,
                    done=row.done,
                )
                for row in employee_rows
            ],
            recent_projects=[
                ProjectService.to_response(project, metrics)
                for project, metrics in recent_rows
            ],
        )
