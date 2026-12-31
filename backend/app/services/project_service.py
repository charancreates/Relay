from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, NotFoundError, ValidationError
from app.core.file_storage import delete_files
from app.db.uow import transaction
from app.models.enums import AuditCategory, NotificationType, ProjectStatus, TaskStatus
from app.models.project import Project
from app.models.user import User
from app.repositories.attachment_repository import AttachmentRepository
from app.repositories.project_member_repository import ProjectMemberRepository
from app.repositories.project_repository import ProjectMetrics, ProjectRepository
from app.repositories.user_repository import UserRepository
from app.schemas.common import PaginatedResponse
from app.schemas.project import ProjectCreate, ProjectResponse, ProjectUpdate
from app.schemas.user import UserSummary
from app.services.audit_log_service import AuditLogService
from app.services.notification_service import NotificationService


def _zero_metrics() -> ProjectMetrics:
    return ProjectMetrics(
        status_counts={task_status.value: 0 for task_status in TaskStatus},
        total_estimated_hours=0.0,
        remaining_estimated_hours=0.0,
    )


class ProjectService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.projects = ProjectRepository(db)
        self.attachments = AttachmentRepository(db)
        self.members = ProjectMemberRepository(db)
        self.users = UserRepository(db)
        self.notifications = NotificationService(db)
        self.audit = AuditLogService(db)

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
    def to_response(project: Project, metrics: ProjectMetrics) -> ProjectResponse:
        return ProjectResponse(
            id=project.id,
            name=project.name,
            description=project.description,
            status=project.status,
            owner_id=project.owner_id,
            owner=UserSummary.model_validate(project.owner) if project.owner else None,
            archived_at=project.archived_at,
            archived_by=(
                UserSummary.model_validate(project.archived_by) if project.archived_by else None
            ),
            task_count=sum(metrics.status_counts.values()),
            total_estimated_hours=metrics.total_estimated_hours,
            remaining_estimated_hours=metrics.remaining_estimated_hours,
            status_counts=metrics.status_counts,
            created_at=project.created_at,
            updated_at=project.updated_at,
        )

    def _log(self, actor: User, message: str, project_id: int | None) -> None:
        self.audit.record(actor, AuditCategory.PROJECT, message, project_id=project_id)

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
        include_archived: bool = False,
        limit: int = 50,
        offset: int = 0,
    ) -> PaginatedResponse[ProjectResponse]:
        rows, total = self.projects.list_with_status_counts(
            organization_id=organization_id,
            status=status_filter,
            include_archived=include_archived,
            limit=limit,
            offset=offset,
        )
        return PaginatedResponse(
            items=[self.to_response(project, metrics) for project, metrics in rows],
            total=total,
            limit=limit,
            offset=offset,
        )

    def get_project_detail(self, project_id: int, *, organization_id: int) -> ProjectResponse:
        project = self._get_or_404(project_id, organization_id)
        metrics = self.projects.get_metrics(project.id, organization_id)
        return self.to_response(project, metrics)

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
            self.members.add(
                project_id=project.id,
                user_id=owner_id,
                organization_id=current_user.organization_id,
            )
            self._log(current_user, f'created the project "{project.name}"', project.id)

        reloaded = self._get_or_404(project.id, current_user.organization_id)
        return self.to_response(reloaded, _zero_metrics())

    def update_project(
        self,
        project_id: int,
        payload: ProjectUpdate,
        *,
        current_user: User,
    ) -> ProjectResponse:
        organization_id = current_user.organization_id
        project = self._get_or_404(project_id, organization_id)
        if project.status == ProjectStatus.ARCHIVED:
            raise ConflictError("Archived projects are read-only. Restore the project first")
        changes = payload.model_dump(exclude_unset=True)

        if "owner_id" in changes:
            self._validate_owner(
                changes["owner_id"],
                organization_id,
                existing_owner_id=project.owner_id,
            )

        changed_fields = [
            field.removesuffix("_id")
            for field, value in changes.items()
            if value != getattr(project, field)
        ]
        if changes:
            with transaction(self.db):
                self.projects.update(project, changes)
                if changes.get("owner_id") is not None:
                    self.members.add(
                        project_id=project.id,
                        user_id=changes["owner_id"],
                        organization_id=organization_id,
                    )
                if changed_fields:
                    self._log(
                        current_user,
                        f'changed the {", ".join(changed_fields)} of the project "{project.name}"',
                        project.id,
                    )

        reloaded = self._get_or_404(project_id, organization_id)
        metrics = self.projects.get_metrics(reloaded.id, organization_id)
        return self.to_response(reloaded, metrics)

    def archive_project(self, project_id: int, *, current_user: User) -> ProjectResponse:
        org_id = current_user.organization_id
        project = self._get_or_404(project_id, org_id)
        if project.status == ProjectStatus.ARCHIVED:
            raise ConflictError("Project is already archived")
        with transaction(self.db):
            self.projects.update(
                project,
                {
                    "status": ProjectStatus.ARCHIVED,
                    "archived_at": datetime.now(UTC),
                    "archived_by_id": current_user.id,
                },
            )
            # Everyone in the organization, not only the project's members.
            self.notifications.notify(
                [user.id for user in self.users.list_active(org_id)],
                actor=current_user,
                type=NotificationType.PROJECT_ARCHIVED,
                message=f'{current_user.full_name} archived the project "{project.name}"',
                project_id=project.id,
            )
            self._log(current_user, f'archived the project "{project.name}"', project.id)
        return self.get_project_detail(project_id, organization_id=org_id)

    def restore_project(self, project_id: int, *, current_user: User) -> ProjectResponse:
        organization_id = current_user.organization_id
        project = self._get_or_404(project_id, organization_id)
        if project.status != ProjectStatus.ARCHIVED:
            raise ConflictError("Project is not archived")
        with transaction(self.db):
            self.projects.update(
                project,
                {"status": ProjectStatus.ACTIVE, "archived_at": None, "archived_by_id": None},
            )
            self._log(current_user, f'restored the project "{project.name}"', project.id)
        return self.get_project_detail(project_id, organization_id=organization_id)

    def delete_project(self, project_id: int, *, current_user: User) -> None:
        project = self._get_or_404(project_id, current_user.organization_id)
        storage_keys = self.attachments.list_storage_keys(project_id=project.id)
        with transaction(self.db):
            self._log(current_user, f'deleted the project "{project.name}"', None)
            self.projects.delete(project)
        delete_files(storage_keys)
