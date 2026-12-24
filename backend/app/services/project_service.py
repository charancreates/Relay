from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.enums import ProjectStatus, TaskStatus
from app.models.project import Project
from app.models.user import User
from app.repositories.project_repository import ProjectRepository
from app.repositories.user_repository import UserRepository
from app.schemas.project import (
    ProjectCreate,
    ProjectDetailResponse,
    ProjectResponse,
    ProjectUpdate,
)
from app.schemas.task import TaskResponse
from app.schemas.user import UserSummary


class ProjectService:
    def __init__(self, db: Session) -> None:
        self.projects = ProjectRepository(db)
        self.users = UserRepository(db)

    def _validate_owner(self, owner_id: int | None, organization_id: int) -> None:
        if owner_id is not None and self.users.get_by_id_in_org(owner_id, organization_id) is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Owner user {owner_id} not found in organization",
            )

    @staticmethod
    def _to_response(project: Project, task_count: int) -> ProjectResponse:
        return ProjectResponse(
            id=project.id,
            name=project.name,
            description=project.description,
            status=project.status,
            owner_id=project.owner_id,
            owner=UserSummary.model_validate(project.owner) if project.owner else None,
            task_count=task_count,
            created_at=project.created_at,
            updated_at=project.updated_at,
        )

    def list_projects(
        self,
        *,
        organization_id: int,
        status_filter: ProjectStatus | None = None,
    ) -> list[ProjectResponse]:
        rows = self.projects.list_with_task_counts(
            organization_id=organization_id,
            status=status_filter,
        )
        return [self._to_response(project, count) for project, count in rows]

    def get_project_detail(self, project_id: int, *, organization_id: int) -> ProjectDetailResponse:
        project = self.projects.get_detail_by_id(project_id, organization_id)
        if project is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Project not found",
            )

        status_counts = {task_status.value: 0 for task_status in TaskStatus}
        sorted_tasks = sorted(
            project.tasks,
            key=lambda task: (task.created_at, task.id),
            reverse=True,
        )
        for task in sorted_tasks:
            status_counts[task.status.value] += 1

        return ProjectDetailResponse(
            id=project.id,
            name=project.name,
            description=project.description,
            status=project.status,
            owner_id=project.owner_id,
            owner=UserSummary.model_validate(project.owner) if project.owner else None,
            task_count=len(sorted_tasks),
            status_counts=status_counts,
            tasks=[TaskResponse.model_validate(task) for task in sorted_tasks],
            created_at=project.created_at,
            updated_at=project.updated_at,
        )

    def create_project(self, payload: ProjectCreate, *, current_user: User) -> ProjectResponse:
        owner_id = payload.owner_id if payload.owner_id is not None else current_user.id
        self._validate_owner(owner_id, current_user.organization_id)
        project = self.projects.create(
            name=payload.name.strip(),
            description=payload.description,
            status=payload.status,
            owner_id=owner_id,
            organization_id=current_user.organization_id,
        )
        return self._to_response(project, 0)

    def update_project(
        self,
        project_id: int,
        payload: ProjectUpdate,
        *,
        organization_id: int,
    ) -> ProjectResponse:
        project = self.projects.get_by_id(project_id, organization_id)
        if project is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Project not found",
            )

        changes = payload.model_dump(exclude_unset=True)
        if "name" in changes:
            if changes["name"] is None:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Project name cannot be null",
                )
            changes["name"] = changes["name"].strip()
        if "status" in changes and changes["status"] is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Project status cannot be null",
            )
        if "owner_id" in changes:
            self._validate_owner(changes["owner_id"], organization_id)

        updated = self.projects.update(project, changes) if changes else project
        task_count = self.projects.get_task_count(updated.id)
        return self._to_response(updated, task_count)

    def delete_project(self, project_id: int, *, organization_id: int) -> None:
        project = self.projects.get_by_id(project_id, organization_id)
        if project is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Project not found",
            )
        self.projects.delete(project)
