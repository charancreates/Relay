from collections import defaultdict
from datetime import date

from sqlalchemy.orm import Session

from app.models.enums import TaskStatus
from app.repositories.dashboard_repository import DashboardRepository
from app.repositories.project_repository import ProjectRepository
from app.schemas.dashboard import (
    DashboardSummaryResponse,
    EmployeeTaskCount,
    LoadStatus,
    TeamWorkloadResponse,
    WorkloadMember,
    WorkloadProject,
    WorkloadTaskItem,
)
from app.services.project_service import ProjectService


def _classify_load(active_tasks: int) -> LoadStatus:
    if active_tasks == 0:
        return "free"
    if active_tasks <= 2:
        return "moderate"
    return "busy"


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
                    review=row.review,
                    done=row.done,
                )
                for row in employee_rows
            ],
            recent_projects=[
                ProjectService.to_response(project, metrics)
                for project, metrics in recent_rows
            ],
        )

    def get_workload(self, *, organization_id: int) -> TeamWorkloadResponse:
        today = date.today()
        employee_rows = [
            row
            for row in self.repo.get_employee_task_distribution(organization_id)
            if row.is_active
        ]
        active_tasks = self.repo.get_active_org_tasks_with_projects(organization_id)
        org_projects = self.repo.get_org_projects_basic(organization_id)

        tasks_by_user: dict[int, list[WorkloadTaskItem]] = defaultdict(list)
        overdue_by_user: dict[int, int] = defaultdict(int)
        est_by_user: dict[int, float] = defaultdict(float)
        projects_by_user: dict[int, set[int]] = defaultdict(set)
        project_active_counts: dict[int, int] = defaultdict(int)
        project_member_ids: dict[int, set[int]] = defaultdict(set)
        unassigned_tasks: list[WorkloadTaskItem] = []

        active_user_ids = {row.user_id for row in employee_rows}

        for task, project_name in active_tasks:
            is_overdue = bool(task.due_date is not None and task.due_date < today)
            item = WorkloadTaskItem(
                id=task.id,
                title=task.title,
                status=task.status,
                priority=task.priority,
                due_date=task.due_date,
                estimated_hours=float(task.estimated_hours)
                if task.estimated_hours is not None
                else None,
                project_id=task.project_id,
                project_name=project_name,
                is_overdue=is_overdue,
            )
            project_active_counts[task.project_id] += 1

            if task.assignee_id is not None and task.assignee_id in active_user_ids:
                tasks_by_user[task.assignee_id].append(item)
                projects_by_user[task.assignee_id].add(task.project_id)
                project_member_ids[task.project_id].add(task.assignee_id)
                if is_overdue:
                    overdue_by_user[task.assignee_id] += 1
                if task.estimated_hours is not None:
                    est_by_user[task.assignee_id] += float(task.estimated_hours)
            else:
                unassigned_tasks.append(item)

        availability_counts = {"free": 0, "moderate": 0, "busy": 0}
        members: list[WorkloadMember] = []
        for row in employee_rows:
            active_items = tasks_by_user.get(row.user_id, [])
            active_count = len(active_items)
            load_status = _classify_load(active_count)
            availability_counts[load_status] += 1
            members.append(
                WorkloadMember(
                    user_id=row.user_id,
                    full_name=row.full_name,
                    email=row.email,
                    role=row.role,
                    is_active=row.is_active,
                    todo=row.todo,
                    in_progress=row.in_progress,
                    review=row.review,
                    done=row.done,
                    active_tasks=active_count,
                    overdue_tasks=overdue_by_user.get(row.user_id, 0),
                    estimated_hours_remaining=round(est_by_user.get(row.user_id, 0.0), 2),
                    load_status=load_status,
                    project_ids=sorted(projects_by_user.get(row.user_id, set())),
                    active_task_items=active_items,
                )
            )

        # Sort busy -> moderate -> free by default for quick capacity scanning.
        members.sort(key=lambda m: (-m.active_tasks, -m.in_progress, m.full_name.lower()))

        projects = [
            WorkloadProject(
                id=pid,
                name=pname,
                active_task_count=project_active_counts.get(pid, 0),
                member_ids=sorted(project_member_ids.get(pid, set())),
            )
            for pid, pname in org_projects
        ]
        projects.sort(key=lambda p: (-p.active_task_count, p.name.lower()))

        return TeamWorkloadResponse(
            availability_counts=availability_counts,
            members=members,
            projects=projects,
            unassigned_tasks=unassigned_tasks,
        )
