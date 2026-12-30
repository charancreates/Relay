from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.enums import ProjectStatus
from app.models.mixins import TimestampMixin

if TYPE_CHECKING:
    from app.models.organization import Organization
    from app.models.task import Task
    from app.models.user import User


class Project(TimestampMixin, Base):
    __tablename__ = "projects"
    __table_args__ = (
        UniqueConstraint("id", "organization_id", name="uq_projects_id_org"),
        ForeignKeyConstraint(
            ["owner_id", "organization_id"],
            ["users.id", "users.organization_id"],
            name="fk_projects_owner_org",
            ondelete="SET NULL (owner_id)",
        ),
        ForeignKeyConstraint(
            ["archived_by_id", "organization_id"],
            ["users.id", "users.organization_id"],
            name="fk_projects_archived_by_org",
            ondelete="SET NULL (archived_by_id)",
        ),
        CheckConstraint(
            "(status = 'archived') = (archived_at IS NOT NULL)",
            name="ck_projects_archived_at_matches_status",
        ),
        CheckConstraint("char_length(btrim(name)) >= 2", name="ck_projects_name_len"),
        Index("ix_projects_owner_status", "owner_id", "status"),
        Index("ix_projects_org_status", "organization_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[ProjectStatus] = mapped_column(
        Enum(
            ProjectStatus,
            name="project_status",
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        nullable=False,
        server_default=ProjectStatus.ACTIVE.value,
    )
    owner_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    archived_by_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    organization_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    organization: Mapped["Organization"] = relationship(
        "Organization",
        back_populates="projects",
    )
    owner: Mapped["User | None"] = relationship(
        "User",
        back_populates="owned_projects",
        foreign_keys=[owner_id, organization_id],
        overlaps="organization,projects",
    )
    archived_by: Mapped["User | None"] = relationship(
        "User",
        foreign_keys=[archived_by_id, organization_id],
        overlaps="organization,projects,owner,owned_projects",
    )
    tasks: Mapped[list["Task"]] = relationship(
        "Task",
        back_populates="project",
        foreign_keys="[Task.project_id, Task.organization_id]",
        cascade="all, delete-orphan",
        passive_deletes=True,
        overlaps="assigned_tasks,assignee",
    )
