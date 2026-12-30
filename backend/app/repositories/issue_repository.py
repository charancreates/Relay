from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session, joinedload

from app.models.enums import IssueSeverity, IssueStatus, TaskActivityAction
from app.models.issue import Issue, IssueActivity, IssueComment
from app.repositories.comment_threads import remove_comment

FINISHED_STATUSES = (IssueStatus.RESOLVED, IssueStatus.CLOSED)


class IssueRepository:
    """Issues with their comments and history."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def list_issues(
        self,
        *,
        organization_id: int,
        project_id: int | None = None,
        status: IssueStatus | None = None,
        severity: IssueSeverity | None = None,
        assignee_id: int | None = None,
        limit: int,
        offset: int,
    ) -> tuple[list[Issue], int]:
        conditions = [Issue.organization_id == organization_id]
        if project_id is not None:
            conditions.append(Issue.project_id == project_id)
        if status is not None:
            conditions.append(Issue.status == status)
        if severity is not None:
            conditions.append(Issue.severity == severity)
        if assignee_id is not None:
            conditions.append(Issue.assignee_id == assignee_id)

        total = self.db.scalar(select(func.count(Issue.id)).where(*conditions))
        stmt = (
            select(Issue)
            .where(*conditions)
            .options(*self._details())
            .order_by(Issue.id.desc())
            .limit(limit)
            .offset(offset)
        )
        return list(self.db.scalars(stmt).all()), int(total or 0)

    def get_by_id(self, issue_id: int, organization_id: int) -> Issue | None:
        stmt = (
            select(Issue)
            .where(Issue.id == issue_id, Issue.organization_id == organization_id)
            .options(*self._details())
            .execution_options(populate_existing=True)
        )
        return self.db.scalar(stmt)

    @staticmethod
    def _details():
        return (
            joinedload(Issue.project),
            joinedload(Issue.task),
            joinedload(Issue.reporter),
            joinedload(Issue.assignee),
        )

    def has_unfinished_issues(
        self, *, project_id: int, assignee_id: int, organization_id: int
    ) -> bool:
        stmt = select(
            exists().where(
                Issue.project_id == project_id,
                Issue.assignee_id == assignee_id,
                Issue.organization_id == organization_id,
                Issue.status.not_in(FINISHED_STATUSES),
            )
        )
        return bool(self.db.scalar(stmt))

    def add(self, issue: Issue) -> None:
        self.db.add(issue)
        self.db.flush()

    def update(self, issue: Issue, changes: dict[str, object]) -> None:
        for field, value in changes.items():
            setattr(issue, field, value)
        self.db.flush()

    def delete(self, issue: Issue) -> None:
        self.db.delete(issue)
        self.db.flush()

    def record(
        self,
        issue: Issue,
        *,
        actor_id: int,
        action: TaskActivityAction,
        field_name: str | None = None,
        old_value: str | None = None,
        new_value: str | None = None,
    ) -> None:
        self.db.add(
            IssueActivity(
                issue_id=issue.id,
                organization_id=issue.organization_id,
                actor_id=actor_id,
                action=action,
                field_name=field_name,
                old_value=old_value,
                new_value=new_value,
            )
        )
        self.db.flush()

    def list_activity(self, issue_id: int, organization_id: int) -> list[IssueActivity]:
        stmt = (
            select(IssueActivity)
            .where(
                IssueActivity.issue_id == issue_id,
                IssueActivity.organization_id == organization_id,
            )
            .options(joinedload(IssueActivity.actor))
            .order_by(IssueActivity.id.desc())
        )
        return list(self.db.scalars(stmt).all())

    def list_comments(self, issue_id: int, organization_id: int) -> list[IssueComment]:
        stmt = (
            select(IssueComment)
            .where(
                IssueComment.issue_id == issue_id,
                IssueComment.organization_id == organization_id,
            )
            .options(joinedload(IssueComment.author))
            .order_by(IssueComment.id)
        )
        return list(self.db.scalars(stmt).all())

    def get_comment(
        self, comment_id: int, *, issue_id: int, organization_id: int
    ) -> IssueComment | None:
        stmt = select(IssueComment).where(
            IssueComment.id == comment_id,
            IssueComment.issue_id == issue_id,
            IssueComment.organization_id == organization_id,
            IssueComment.is_deleted.is_(False),
        )
        return self.db.scalar(stmt)

    def add_comment(
        self, issue: Issue, *, author_id: int, body: str, parent_id: int | None
    ) -> IssueComment:
        comment = IssueComment(
            issue_id=issue.id,
            organization_id=issue.organization_id,
            author_id=author_id,
            body=body,
            parent_id=parent_id,
        )
        self.db.add(comment)
        self.db.flush()
        return comment

    def delete_comment(self, comment: IssueComment) -> None:
        remove_comment(self.db, comment)
