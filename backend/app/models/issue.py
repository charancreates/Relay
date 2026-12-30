from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.enums import IssueSeverity, IssueStatus, ProjectStatus, TaskActivityAction
from app.models.mixins import TimestampMixin

if TYPE_CHECKING:
    from app.models.project import Project
    from app.models.task import Task
    from app.models.user import User


class Issue(TimestampMixin, Base):
    __tablename__ = "issues"
    __table_args__ = (
        ForeignKeyConstraint(
            ["project_id", "organization_id"],
            ["projects.id", "projects.organization_id"],
            name="fk_issues_project_org",
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["assignee_id", "organization_id"],
            ["users.id", "users.organization_id"],
            name="fk_issues_assignee_org",
            ondelete="SET NULL (assignee_id)",
        ),
        CheckConstraint("char_length(btrim(title)) >= 2", name="ck_issues_title_len"),
        Index("ix_issues_project_id_id", "project_id", "id"),
        Index("ix_issues_assignee_id", "assignee_id"),
        Index("ix_issues_task_id", "task_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    organization_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    project_id: Mapped[int] = mapped_column(Integer, nullable=False)
    task_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("tasks.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    severity: Mapped[IssueSeverity] = mapped_column(
        Enum(
            IssueSeverity,
            name="issue_severity",
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        nullable=False,
    )
    status: Mapped[IssueStatus] = mapped_column(
        Enum(
            IssueStatus,
            name="issue_status",
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        nullable=False,
        server_default=IssueStatus.OPEN.value,
    )
    reporter_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    assignee_id: Mapped[int | None] = mapped_column(Integer, nullable=True)

    project: Mapped["Project"] = relationship(
        "Project", foreign_keys=[project_id, organization_id], overlaps="assignee"
    )
    task: Mapped["Task | None"] = relationship("Task")
    reporter: Mapped["User | None"] = relationship("User", foreign_keys=[reporter_id])
    assignee: Mapped["User | None"] = relationship(
        "User", foreign_keys=[assignee_id, organization_id], overlaps="project"
    )

    @property
    def project_is_archived(self) -> bool:
        return self.project.status == ProjectStatus.ARCHIVED


class IssueComment(Base):
    __tablename__ = "issue_comments"
    __table_args__ = (Index("ix_issue_comments_issue_id_id", "issue_id", "id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    issue_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("issues.id", ondelete="CASCADE"), nullable=False
    )
    organization_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    author_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    # The comment this one answers. Threads are one level deep.
    parent_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("issue_comments.id", name="fk_issue_comments_parent", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    body: Mapped[str] = mapped_column(Text, nullable=False)
    # A deleted comment stays as an empty placeholder while it has replies.
    is_deleted: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    author: Mapped["User | None"] = relationship("User")


class IssueActivity(Base):
    __tablename__ = "issue_activities"
    __table_args__ = (Index("ix_issue_activities_issue_id_id", "issue_id", "id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    issue_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("issues.id", ondelete="CASCADE"), nullable=False
    )
    organization_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    actor_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    # The same actions, and the same database type, as the task history.
    action: Mapped[TaskActivityAction] = mapped_column(
        Enum(
            TaskActivityAction,
            name="task_activity_action",
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        nullable=False,
    )
    field_name: Mapped[str | None] = mapped_column(String(40), nullable=True)
    old_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    new_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    actor: Mapped["User | None"] = relationship("User")
