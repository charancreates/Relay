from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, NotFoundError, ValidationError
from app.db.uow import transaction
from app.models.enums import AuditCategory, ProjectStatus
from app.models.project import Project
from app.models.user import User
from app.repositories.issue_repository import IssueRepository
from app.repositories.project_member_repository import ProjectMemberRepository
from app.repositories.project_repository import ProjectRepository
from app.repositories.task_repository import TaskRepository
from app.repositories.user_repository import UserRepository
from app.schemas.project_member import ProjectMemberResponse
from app.schemas.user import UserSummary
from app.services.audit_log_service import AuditLogService


class ProjectMemberService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.audit = AuditLogService(db)
        self.issues = IssueRepository(db)
        self.members = ProjectMemberRepository(db)
        self.projects = ProjectRepository(db)
        self.tasks = TaskRepository(db)
        self.users = UserRepository(db)

    def _get_project_or_404(self, project_id: int, organization_id: int) -> Project:
        project = self.projects.get_by_id(project_id, organization_id)
        if project is None:
            raise NotFoundError("Project not found")
        return project

    def _get_editable_project(self, project_id: int, organization_id: int) -> Project:
        project = self._get_project_or_404(project_id, organization_id)
        if project.status == ProjectStatus.ARCHIVED:
            raise ConflictError("Archived projects are read-only. Restore the project first")
        return project

    def list_members(
        self, project_id: int, *, organization_id: int
    ) -> list[ProjectMemberResponse]:
        project = self._get_project_or_404(project_id, organization_id)
        return [
            ProjectMemberResponse(
                user=UserSummary.model_validate(member.user),
                is_owner=member.user_id == project.owner_id,
                added_at=member.created_at,
            )
            for member in self.members.list_for_project(project_id, organization_id)
        ]

    def add_member(
        self, project_id: int, user_id: int, *, current_user: User
    ) -> list[ProjectMemberResponse]:
        organization_id = current_user.organization_id
        project = self._get_editable_project(project_id, organization_id)
        user = self.users.get_by_id_in_org(user_id, organization_id)
        if user is None:
            raise NotFoundError(f"User {user_id} not found in organization")
        if not user.is_active:
            raise ValidationError("Cannot add an inactive user to a project")

        with transaction(self.db):
            added = self.members.add(
                project_id=project_id,
                user_id=user_id,
                organization_id=organization_id,
            )
            if added:
                self.audit.record(
                    current_user,
                    AuditCategory.PROJECT,
                    f'added {user.full_name} to the project "{project.name}"',
                    project_id=project.id,
                )
        if not added:
            raise ConflictError("User is already a member of this project")
        return self.list_members(project_id, organization_id=organization_id)

    def remove_member(self, project_id: int, user_id: int, *, current_user: User) -> None:
        organization_id = current_user.organization_id
        project = self._get_editable_project(project_id, organization_id)
        if project.owner_id == user_id:
            raise ConflictError("The project owner cannot be removed from the project")
        if self.tasks.has_open_tasks(
            project_id=project_id,
            assignee_id=user_id,
            organization_id=organization_id,
        ):
            raise ConflictError("Reassign this member's unfinished tasks before removing them")

        if self.issues.has_unfinished_issues(
            project_id=project_id,
            assignee_id=user_id,
            organization_id=organization_id,
        ):
            raise ConflictError("Reassign this member's unfinished issues before removing them")

        with transaction(self.db):
            removed = self.members.remove(
                project_id=project_id,
                user_id=user_id,
                organization_id=organization_id,
            )
            user = self.users.get_by_id_in_org(user_id, organization_id)
            if removed and user is not None:
                self.audit.record(
                    current_user,
                    AuditCategory.PROJECT,
                    f'removed {user.full_name} from the project "{project.name}"',
                    project_id=project.id,
                )
        if not removed:
            raise NotFoundError("Project member not found")
