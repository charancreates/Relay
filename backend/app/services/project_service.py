from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError, ValidationError
from app.db.uow import transaction
from app.models.enums import ProjectStatus, TaskStatus
from app.models.project import Project
from app.models.user import User
from app.repositories.project_repository import ProjectRepository
from app.repositories.user_repository import UserRepository
from app.schemas.common import PaginatedResponse
from app.schemas.project import ProjectCreate, ProjectResponse, ProjectUpdate
from app.schemas.user import UserSummary


def _zero_status_counts() -> dict[str, int]:
    return {task_status.value: 0 for task_status in TaskStatus}


class ProjectService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.projects = ProjectRepository(db)
        self.users = UserRepository(db)

    def _validate_owner(
        self,
        owner_id: int | None,
        organization_id: int,
        *,
        existing_owner_id: int | None = None,
    ) -> None:
        if owner_id is None:
            return
        owner = self.users.get_by_id_in_org(owner_id, organization_id)
        if owner is None:
            raise NotFoundError(f"Owner user {owner_id} not found in organization")
        if not owner.is_active and owner_id != existing_owner_id:
            raise ValidationError("Cannot assign an inactive user as project owner")

    @staticmethod
    def to_response(project: Project, status_counts: dict[str, int]) -> ProjectResponse:
        return ProjectResponse(
            id=project.id,
            name=project.name,
            description=project.description,
            status=project.status,
            owner_id=project.owner_id,
            owner=UserSummary.model_validate(project.owner) if project.owner else None,
            task_count=sum(status_counts.values()),
            status_counts=status_counts,
            created_at=project.created_at,
            updated_at=project.updated_at,
        )

    def _get_or_404(self, project_id: int, organization_id: int) -> Project:
        project = self.projects.get_by_id(project_id, organization_id)
        if project is None:
            raise NotFoundError("Project not found")
        return project

    def list_projects(
        self,
        *,
        organization_id: int,
        status_filter: ProjectStatus | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> PaginatedResponse[ProjectResponse]:
        rows, total = self.projects.list_with_status_counts(
            organization_id=organization_id,
            status=status_filter,
            limit=limit,
            offset=offset,
        )
        return PaginatedResponse(
            items=[self.to_response(project, counts) for project, counts in rows],
            total=total,
            limit=limit,
            offset=offset,
        )

    def get_project_detail(self, project_id: int, *, organization_id: int) -> ProjectResponse:
        project = self._get_or_404(project_id, organization_id)
        status_counts = self.projects.get_status_counts(project.id, organization_id)
        return self.to_response(project, status_counts)

    def create_project(self, payload: ProjectCreate, *, current_user: User) -> ProjectResponse:
        owner_id = payload.owner_id if payload.owner_id is not None else current_user.id
        self._validate_owner(owner_id, current_user.organization_id)

        with transaction(self.db):
            project = self.projects.create(
                name=payload.name,
                description=payload.description,
                status=payload.status,
                owner_id=owner_id,
                organization_id=current_user.organization_id,
            )

        reloaded = self._get_or_404(project.id, current_user.organization_id)
        return self.to_response(reloaded, _zero_status_counts())

    def update_project(
        self,
        project_id: int,
        payload: ProjectUpdate,
        *,
        organization_id: int,
    ) -> ProjectResponse:
        project = self._get_or_404(project_id, organization_id)
        changes = payload.model_dump(exclude_unset=True)

        if "owner_id" in changes:
            self._validate_owner(
                changes["owner_id"],
                organization_id,
                existing_owner_id=project.owner_id,
            )

        if changes:
            with transaction(self.db):
                self.projects.update(project, changes)

        reloaded = self._get_or_404(project_id, organization_id)
        status_counts = self.projects.get_status_counts(reloaded.id, organization_id)
        return self.to_response(reloaded, status_counts)

    def delete_project(self, project_id: int, *, organization_id: int) -> None:
        project = self._get_or_404(project_id, organization_id)
        with transaction(self.db):
            self.projects.delete(project)
