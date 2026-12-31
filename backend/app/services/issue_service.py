from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.db.uow import transaction
from app.models.enums import (
    AuditCategory,
    IssueSeverity,
    IssueStatus,
    NotificationType,
    ProjectStatus,
    TaskActivityAction,
    UserRole,
)
from app.models.issue import Issue, IssueActivity, IssueComment
from app.models.project_member import ProjectMember
from app.models.user import User
from app.repositories.issue_repository import IssueRepository
from app.repositories.project_member_repository import ProjectMemberRepository
from app.repositories.project_repository import ProjectRepository
from app.repositories.task_repository import TaskRepository
from app.schemas.comment import CommentCreate
from app.schemas.common import PaginatedResponse
from app.schemas.issue import IssueCreate, IssueResponse, IssueUpdate
from app.services.audit_log_service import AuditLogService, describe_change
from app.services.notification_service import NotificationService


class IssueService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.issues = IssueRepository(db)
        self.projects = ProjectRepository(db)
        self.members = ProjectMemberRepository(db)
        self.tasks = TaskRepository(db)
        self.notifications = NotificationService(db)
        self.audit = AuditLogService(db)

    def _log(self, actor: User, message: str, issue: Issue) -> None:
        self.audit.record(actor, AuditCategory.ISSUE, message, project_id=issue.project_id)

    def _record(
        self,
        issue: Issue,
        actor: User,
        *,
        action: TaskActivityAction,
        field_name: str | None = None,
        old_value: str | None = None,
        new_value: str | None = None,
    ) -> None:
        """Add a change to the issue's own history and to the organization's activity log."""
        self.issues.record(
            issue,
            actor_id=actor.id,
            action=action,
            field_name=field_name,
            old_value=old_value,
            new_value=new_value,
        )
        message = describe_change(
            f'the issue "{issue.title}"',
            action,
            field_name=field_name,
            old_value=old_value,
            new_value=new_value,
        )
        self._log(actor, message, issue)

    def _get_or_404(self, issue_id: int, organization_id: int) -> Issue:
        issue = self.issues.get_by_id(issue_id, organization_id)
        if issue is None:
            raise NotFoundError("Issue not found")
        return issue

    @staticmethod
    def _ensure_not_archived(issue: Issue) -> None:
        if issue.project_is_archived:
            raise ConflictError("Issues in an archived project are read-only")

    def _validate_links(
        self,
        *,
        project_id: int,
        organization_id: int,
        members: list[ProjectMember],
        assignee_id: int | None,
        task_id: int | None,
    ) -> None:
        if assignee_id is not None:
            member = next((m for m in members if m.user_id == assignee_id), None)
            if member is None:
                raise ValidationError("Issues can only be assigned to project members")
            if not member.user.is_active:
                raise ValidationError("Cannot assign an issue to an inactive user")
        if task_id is not None:
            task = self.tasks.get_by_id(task_id, organization_id)
            if task is None or task.project_id != project_id:
                raise ValidationError("The linked task must belong to the same project")

    def list_issues(
        self,
        *,
        organization_id: int,
        project_id: int | None,
        status: IssueStatus | None,
        severity: IssueSeverity | None,
        assignee_id: int | None,
        limit: int,
        offset: int,
    ) -> PaginatedResponse[IssueResponse]:
        items, total = self.issues.list_issues(
            organization_id=organization_id,
            project_id=project_id,
            status=status,
            severity=severity,
            assignee_id=assignee_id,
            limit=limit,
            offset=offset,
        )
        return PaginatedResponse(
            items=[IssueResponse.model_validate(item) for item in items],
            total=total,
            limit=limit,
            offset=offset,
        )

    def get_issue(self, issue_id: int, *, organization_id: int) -> Issue:
        return self._get_or_404(issue_id, organization_id)

    def list_activity(self, issue_id: int, *, organization_id: int) -> list[IssueActivity]:
        self._get_or_404(issue_id, organization_id)
        return self.issues.list_activity(issue_id, organization_id)

    def create_issue(self, payload: IssueCreate, *, current_user: User) -> Issue:
        org_id = current_user.organization_id
        project = self.projects.get_by_id(payload.project_id, org_id)
        if project is None:
            raise NotFoundError("Project not found")
        members = self.members.list_for_project(project.id, org_id)
        member_ids = {member.user_id for member in members}
        if current_user.role == UserRole.EMPLOYEE and current_user.id not in member_ids:
            raise ForbiddenError("Only project members can raise issues")
        if project.status == ProjectStatus.ARCHIVED:
            raise ConflictError("Cannot raise issues in an archived project")
        self._validate_links(
            project_id=project.id,
            organization_id=org_id,
            members=members,
            assignee_id=payload.assignee_id,
            task_id=payload.task_id,
        )

        issue = Issue(
            **payload.model_dump(), organization_id=org_id, reporter_id=current_user.id
        )
        with transaction(self.db):
            self.issues.add(issue)
            self._record(
                issue,
                current_user,
                action=TaskActivityAction.CREATED,
                new_value=issue.title,
            )
            # The assignee gets the more specific message instead of both.
            self.notifications.notify(
                member_ids - {issue.assignee_id},
                actor=current_user,
                type=NotificationType.ISSUE_RAISED,
                message=f'{current_user.full_name} raised the issue "{issue.title}" '
                f"in {project.name}",
                project_id=project.id,
                issue_id=issue.id,
            )
            self._notify_assignee(issue, current_user)
        return self._get_or_404(issue.id, org_id)

    def _notify_assignee(self, issue: Issue, actor: User) -> None:
        self.notifications.notify(
            [issue.assignee_id],
            actor=actor,
            type=NotificationType.ISSUE_ASSIGNED,
            message=f'{actor.full_name} assigned you the issue "{issue.title}"',
            project_id=issue.project_id,
            issue_id=issue.id,
        )

    def update_issue(self, issue_id: int, payload: IssueUpdate, *, current_user: User) -> Issue:
        org_id = current_user.organization_id
        issue = self._get_or_404(issue_id, org_id)
        if current_user.role == UserRole.EMPLOYEE and current_user.id not in (
            issue.reporter_id,
            issue.assignee_id,
        ):
            raise ForbiddenError("Employees can only change issues they reported or are assigned")
        self._ensure_not_archived(issue)

        changes = {
            field: value
            for field, value in payload.model_dump(exclude_unset=True).items()
            if value != getattr(issue, field)
        }
        if not changes:
            return issue
        self._validate_links(
            project_id=issue.project_id,
            organization_id=org_id,
            members=self.members.list_for_project(issue.project_id, org_id),
            assignee_id=changes.get("assignee_id"),
            task_id=changes.get("task_id"),
        )

        before = {field: self._describe(issue, field) for field in changes}
        with transaction(self.db):
            self.issues.update(issue, changes)
            issue = self._get_or_404(issue_id, org_id)
            for field, old_value in before.items():
                self._record(
                    issue,
                    current_user,
                    action=self._action_for(field, changes[field]),
                    field_name=field.removesuffix("_id"),
                    old_value=old_value,
                    new_value=self._describe(issue, field),
                )
            if "assignee_id" in changes:
                self._notify_assignee(issue, current_user)
        return self._get_or_404(issue_id, org_id)

    def delete_issue(self, issue_id: int, *, current_user: User) -> None:
        issue = self._get_or_404(issue_id, current_user.organization_id)
        self._ensure_not_archived(issue)
        with transaction(self.db):
            self._log(current_user, f'deleted the issue "{issue.title}"', issue)
            self.issues.delete(issue)

    @staticmethod
    def _describe(issue: Issue, field: str) -> str | None:
        """The value to keep in the history: names for people and tasks, not their ids."""
        if field == "assignee_id":
            return issue.assignee.full_name if issue.assignee else None
        if field == "task_id":
            return issue.task.title if issue.task else None
        value = getattr(issue, field)
        return value.value if isinstance(value, (IssueStatus, IssueSeverity)) else value

    @staticmethod
    def _action_for(field: str, new_value: object) -> TaskActivityAction:
        if field == "status":
            return TaskActivityAction.STATUS_CHANGED
        if field == "assignee_id":
            return (
                TaskActivityAction.UNASSIGNED
                if new_value is None
                else TaskActivityAction.ASSIGNED
            )
        return TaskActivityAction.UPDATED

    def list_comments(self, issue_id: int, *, organization_id: int) -> list[IssueComment]:
        self._get_or_404(issue_id, organization_id)
        return self.issues.list_comments(issue_id, organization_id)

    def add_comment(
        self, issue_id: int, payload: CommentCreate, *, current_user: User
    ) -> IssueComment:
        org_id = current_user.organization_id
        issue = self._get_or_404(issue_id, org_id)
        self._ensure_not_archived(issue)
        answered = (
            self._get_comment(payload.parent_id, issue_id, org_id) if payload.parent_id else None
        )
        with transaction(self.db):
            comment = self.issues.add_comment(
                issue,
                author_id=current_user.id,
                body=payload.body,
                # Answering a reply adds to the same thread.
                parent_id=(answered.parent_id or answered.id) if answered else None,
            )
            self.notifications.comment_added(
                payload.body,
                actor=current_user,
                reply_to_id=answered.author_id if answered else None,
                subject=f'the issue "{issue.title}"',
                project_id=issue.project_id,
                issue_id=issue.id,
            )
            self._log(current_user, f'commented on the issue "{issue.title}"', issue)
        return comment

    def _get_comment(
        self, comment_id: int, issue_id: int, organization_id: int
    ) -> IssueComment:
        comment = self.issues.get_comment(
            comment_id, issue_id=issue_id, organization_id=organization_id
        )
        if comment is None:
            raise NotFoundError("Comment not found")
        return comment

    def delete_comment(self, issue_id: int, comment_id: int, *, current_user: User) -> None:
        org_id = current_user.organization_id
        issue = self._get_or_404(issue_id, org_id)
        self._ensure_not_archived(issue)
        comment = self._get_comment(comment_id, issue_id, org_id)
        if current_user.role == UserRole.EMPLOYEE and comment.author_id != current_user.id:
            raise ForbiddenError("Employees can only delete their own comments")
        with transaction(self.db):
            self.issues.delete_comment(comment)
            self._log(current_user, f'deleted a comment on the issue "{issue.title}"', issue)
