from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.enums import TaskStatus, UserRole
from app.models.task import Task
from app.models.user import User
from app.repositories.project_repository import ProjectRepository
from app.repositories.task_repository import SortBy, SortOrder, TaskRepository
from app.repositories.user_repository import UserRepository
from app.schemas.task import TaskCreate, TaskStatusUpdate, TaskUpdate


class TaskService:
    def __init__(self, db: Session) -> None:
        self.tasks = TaskRepository(db)
        self.projects = ProjectRepository(db)
        self.users = UserRepository(db)

    def _validate_project(self, project_id: int, organization_id: int) -> None:
        if self.projects.get_by_id(project_id, organization_id) is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Project {project_id} not found",
            )

    def _validate_assignee(self, assignee_id: int | None, organization_id: int) -> None:
        if (
            assignee_id is not None
            and self.users.get_by_id_in_org(assignee_id, organization_id) is None
        ):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Assignee user {assignee_id} not found in organization",
            )

    def _get_or_404(self, task_id: int, organization_id: int) -> Task:
        task = self.tasks.get_by_id(task_id, organization_id)
        if task is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Task not found",
            )
        return task

    def list_tasks(
        self,
        *,
        organization_id: int,
        project_id: int | None = None,
        status_filter: TaskStatus | None = None,
        assignee_id: int | None = None,
        unassigned: bool = False,
        search: str | None = None,
        sort_by: SortBy = "created_at",
        sort_order: SortOrder = "desc",
    ) -> list[Task]:
        return self.tasks.list_tasks(
            organization_id=organization_id,
            project_id=project_id,
            status=status_filter,
            assignee_id=assignee_id,
            unassigned=unassigned,
            search=search,
            sort_by=sort_by,
            sort_order=sort_order,
        )

    def get_task(self, task_id: int, *, organization_id: int) -> Task:
        return self._get_or_404(task_id, organization_id)

    def create_task(self, payload: TaskCreate, *, organization_id: int) -> Task:
        self._validate_project(payload.project_id, organization_id)
        self._validate_assignee(payload.assignee_id, organization_id)
        return self.tasks.create(
            organization_id=organization_id,
            title=payload.title.strip(),
            description=payload.description,
            status=payload.status,
            priority=payload.priority,
            due_date=payload.due_date,
            project_id=payload.project_id,
            assignee_id=payload.assignee_id,
        )

    def update_task(
        self,
        task_id: int,
        payload: TaskUpdate,
        *,
        organization_id: int,
    ) -> Task:
        task = self._get_or_404(task_id, organization_id)
        changes = payload.model_dump(exclude_unset=True)

        if "title" in changes:
            if changes["title"] is None:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Task title cannot be null",
                )
            changes["title"] = changes["title"].strip()
        if "status" in changes and changes["status"] is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Task status cannot be null",
            )
        if "priority" in changes and changes["priority"] is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Task priority cannot be null",
            )
        if "assignee_id" in changes:
            self._validate_assignee(changes["assignee_id"], organization_id)

        return (
            self.tasks.update(task, changes, organization_id=organization_id)
            if changes
            else task
        )

    def update_task_status(
        self,
        task_id: int,
        payload: TaskStatusUpdate,
        *,
        current_user: User,
    ) -> Task:
        task = self._get_or_404(task_id, current_user.organization_id)

        if current_user.role == UserRole.EMPLOYEE and task.assignee_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Employees can only update status for their own assigned tasks",
            )

        return self.tasks.update(
            task,
            {"status": payload.status},
            organization_id=current_user.organization_id,
        )

    def delete_task(self, task_id: int, *, organization_id: int) -> None:
        task = self._get_or_404(task_id, organization_id)
        self.tasks.delete(task)
