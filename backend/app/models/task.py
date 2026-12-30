from datetime import date
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    Date,
    Enum,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.enums import ProjectStatus, TaskPriority, TaskStatus
from app.models.mixins import TimestampMixin

if TYPE_CHECKING:
    from app.models.project import Project
    from app.models.task_activity import TaskActivity
    from app.models.user import User


class Task(TimestampMixin, Base):
    __tablename__ = "tasks"
    __table_args__ = (
        ForeignKeyConstraint(
            ["project_id", "organization_id"],
            ["projects.id", "projects.organization_id"],
            name="fk_tasks_project_org",
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["assignee_id", "organization_id"],
            ["users.id", "users.organization_id"],
            name="fk_tasks_assignee_org",
            ondelete="SET NULL (assignee_id)",
        ),
        CheckConstraint("char_length(btrim(title)) >= 2", name="ck_tasks_title_len"),
        CheckConstraint(
            "estimated_hours IS NULL OR (estimated_hours > 0 AND estimated_hours <= 1000)",
            name="ck_tasks_estimated_hours_range",
        ),
        Index("ix_tasks_org_status", "organization_id", "status"),
        Index("ix_tasks_org_due_date", "organization_id", "due_date"),
        Index("ix_tasks_project_status_position", "project_id", "status", "position"),
        Index("ix_tasks_assignee_status", "assignee_id", "status"),
        Index("ix_tasks_project_priority_created", "project_id", "priority", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[TaskStatus] = mapped_column(
        Enum(
            TaskStatus,
            name="task_status",
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        nullable=False,
        server_default=TaskStatus.TODO.value,
    )
    # Order of the card inside its board column, lowest first.
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    priority: Mapped[TaskPriority] = mapped_column(
        Enum(
            TaskPriority,
            name="task_priority",
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        nullable=False,
        server_default=TaskPriority.MEDIUM.value,
    )
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    estimated_hours: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    project_id: Mapped[int] = mapped_column(Integer, nullable=False)
    assignee_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    organization_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    project: Mapped["Project"] = relationship(
        "Project",
        back_populates="tasks",
        foreign_keys=[project_id, organization_id],
        overlaps="assigned_tasks,assignee",
    )
    assignee: Mapped["User | None"] = relationship(
        "User",
        back_populates="assigned_tasks",
        foreign_keys=[assignee_id, organization_id],
        overlaps="project,tasks",
    )
    activities: Mapped[list["TaskActivity"]] = relationship(
        "TaskActivity",
        back_populates="task",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="TaskActivity.created_at.desc(), TaskActivity.id.desc()",
    )

    @property
    def project_is_archived(self) -> bool:
        return self.project.status == ProjectStatus.ARCHIVED
