"""Idempotent seed script for local development and testing.

Run from `backend/`:
    python -m app.db.seed
"""

from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import (
    Organization,
    Project,
    ProjectStatus,
    Task,
    TaskActivity,
    TaskActivityAction,
    TaskPriority,
    TaskStatus,
    User,
    UserRole,
)
from app.repositories.project_member_repository import ProjectMemberRepository
from app.repositories.task_repository import TaskRepository

DEMO_ORG_NAME = "Relay Demo"
DEMO_ORG_SLUG = "relay-demo"

SEED_USERS = [
    ("Ada Admin", "admin@relay.dev", "Admin123!", UserRole.ADMIN),
    ("Maya Manager", "manager@relay.dev", "Manager123!", UserRole.MANAGER),
    ("Alice Rivera", "alice@relay.dev", "Employee123!", UserRole.EMPLOYEE),
    ("Bob Patel", "bob@relay.dev", "Employee123!", UserRole.EMPLOYEE),
]


def _get_or_create_demo_org(db: Session) -> tuple[Organization, bool]:
    existing = db.scalar(select(Organization).where(Organization.slug == DEMO_ORG_SLUG))
    if existing is not None:
        return existing, False

    org = Organization(name=DEMO_ORG_NAME, slug=DEMO_ORG_SLUG)
    db.add(org)
    db.flush()
    return org, True


def _get_or_create_user(
    db: Session,
    *,
    organization_id: int,
    full_name: str,
    email: str,
    password: str,
    role: UserRole,
) -> tuple[User, bool]:
    existing = db.scalar(
        select(User).where(User.email == email, User.organization_id == organization_id)
    )
    if existing is not None:
        return existing, False

    user = User(
        full_name=full_name,
        email=email,
        hashed_password=hash_password(password),
        role=role,
        is_active=True,
        organization_id=organization_id,
    )
    db.add(user)
    db.flush()
    return user, True


def _get_or_create_project(
    db: Session,
    *,
    organization_id: int,
    name: str,
    description: str,
    status: ProjectStatus,
    owner_id: int | None,
) -> tuple[Project, bool]:
    existing = db.scalar(
        select(Project).where(
            Project.organization_id == organization_id,
            Project.name == name,
        )
    )
    if existing is not None:
        return existing, False

    project = Project(
        name=name,
        description=description,
        status=status,
        owner_id=owner_id,
        organization_id=organization_id,
    )
    db.add(project)
    db.flush()
    if owner_id is not None:
        ProjectMemberRepository(db).add(
            project_id=project.id, user_id=owner_id, organization_id=organization_id
        )
    return project, True


def _get_or_create_task(
    db: Session,
    *,
    organization_id: int,
    project_id: int,
    title: str,
    description: str,
    status: TaskStatus,
    priority: TaskPriority,
    due_date: date | None,
    estimated_hours: Decimal | None,
    assignee_id: int | None,
    actor_id: int | None,
) -> tuple[Task, bool]:
    existing = db.scalar(
        select(Task).where(
            Task.organization_id == organization_id,
            Task.project_id == project_id,
            Task.title == title,
        )
    )
    if existing is not None:
        if existing.estimated_hours is None and estimated_hours is not None:
            existing.estimated_hours = estimated_hours
            db.flush()
        return existing, False

    task = Task(
        organization_id=organization_id,
        project_id=project_id,
        title=title,
        description=description,
        status=status,
        position=TaskRepository(db).next_position(project_id=project_id, status=status),
        priority=priority,
        due_date=due_date,
        estimated_hours=estimated_hours,
        assignee_id=assignee_id,
    )
    db.add(task)
    db.flush()
    if assignee_id is not None:
        ProjectMemberRepository(db).add(
            project_id=project_id, user_id=assignee_id, organization_id=organization_id
        )
    db.add(
        TaskActivity(
            task_id=task.id,
            organization_id=organization_id,
            actor_id=actor_id,
            action=TaskActivityAction.CREATED,
            new_value=title,
        )
    )
    db.flush()
    return task, True


def seed_database(db: Session) -> dict[str, int]:
    today = date.today()
    counts = {
        "orgs_created": 0,
        "users_created": 0,
        "projects_created": 0,
        "tasks_created": 0,
    }

    demo_org, org_created = _get_or_create_demo_org(db)
    if org_created:
        counts["orgs_created"] += 1

    users_by_email: dict[str, User] = {}
    for full_name, email, password, role in SEED_USERS:
        user, created = _get_or_create_user(
            db,
            organization_id=demo_org.id,
            full_name=full_name,
            email=email,
            password=password,
            role=role,
        )
        users_by_email[email] = user
        if created:
            counts["users_created"] += 1

    admin = users_by_email["admin@relay.dev"]
    manager = users_by_email["manager@relay.dev"]
    alice = users_by_email["alice@relay.dev"]
    bob = users_by_email["bob@relay.dev"]

    project_specs = [
        (
            "Relay Platform MVP",
            "Core backend API, RBAC, and Kanban task board for the initial release.",
            ProjectStatus.ACTIVE,
            manager.id,
        ),
        (
            "Q1 Marketing Website",
            "Landing page refresh, product screenshots, and docs onboarding flow.",
            ProjectStatus.ACTIVE,
            admin.id,
        ),
        (
            "Legacy Docs Migration",
            "Completed archive project kept with zero tasks for edge-case testing.",
            ProjectStatus.COMPLETED,
            manager.id,
        ),
    ]

    projects_by_name: dict[str, Project] = {}
    for name, description, status, owner_id in project_specs:
        project, created = _get_or_create_project(
            db,
            organization_id=demo_org.id,
            name=name,
            description=description,
            status=status,
            owner_id=owner_id,
        )
        projects_by_name[name] = project
        if created:
            counts["projects_created"] += 1

    mvp = projects_by_name["Relay Platform MVP"]
    marketing = projects_by_name["Q1 Marketing Website"]

    task_specs = [
        (
            mvp.id,
            "Design database schema",
            "Finalize User, Project, and Task tables with composite indexes.",
            TaskStatus.DONE,
            TaskPriority.HIGH,
            today - timedelta(days=2),
            Decimal("3.00"),
            alice.id,
        ),
        (
            mvp.id,
            "Implement JWT login endpoint",
            "Return signed HS256 bearer tokens from /api/v1/auth/login.",
            TaskStatus.DONE,
            TaskPriority.URGENT,
            today - timedelta(days=1),
            Decimal("2.50"),
            bob.id,
        ),
        (
            mvp.id,
            "Build Projects CRUD endpoints",
            "List, create, update, delete, and nested detail endpoints with RBAC.",
            TaskStatus.IN_PROGRESS,
            TaskPriority.HIGH,
            today + timedelta(days=3),
            Decimal("5.00"),
            alice.id,
        ),
        (
            mvp.id,
            "Add Kanban status drag-and-drop",
            "Wire PATCH /tasks/{id}/status with optimistic TanStack Query updates.",
            TaskStatus.IN_PROGRESS,
            TaskPriority.MEDIUM,
            today + timedelta(days=6),
            Decimal("4.50"),
            bob.id,
        ),
        (
            mvp.id,
            "Write Pytest RBAC integration tests",
            "Cover 403 blocks for employees and 0-task project edge cases.",
            TaskStatus.TODO,
            TaskPriority.HIGH,
            today + timedelta(days=5),
            Decimal("3.50"),
            alice.id,
        ),
        (
            mvp.id,
            "Configure production Nginx Dockerfile",
            "Serve built React bundle and proxy /api requests to FastAPI.",
            TaskStatus.TODO,
            TaskPriority.LOW,
            today + timedelta(days=10),
            Decimal("2.00"),
            None,
        ),
        (
            marketing.id,
            "Draft hero copy and value props",
            "Short headline and 3 key features for the landing page.",
            TaskStatus.DONE,
            TaskPriority.MEDIUM,
            today - timedelta(days=3),
            Decimal("1.50"),
            bob.id,
        ),
        (
            marketing.id,
            "Record product walkthrough GIF",
            "Show table/Kanban toggle and role-aware navigation.",
            TaskStatus.TODO,
            TaskPriority.MEDIUM,
            today + timedelta(days=7),
            Decimal("1.00"),
            bob.id,
        ),
        (
            marketing.id,
            "Audit mobile responsiveness",
            "Verify breakpoints for dashboard cards and Kanban columns.",
            TaskStatus.TODO,
            TaskPriority.URGENT,
            today + timedelta(days=2),
            Decimal("2.50"),
            alice.id,
        ),
    ]

    for (
        project_id,
        title,
        description,
        status,
        priority,
        due_date,
        estimated_hours,
        assignee_id,
    ) in task_specs:
        _, created = _get_or_create_task(
            db,
            organization_id=demo_org.id,
            project_id=project_id,
            title=title,
            description=description,
            status=status,
            priority=priority,
            due_date=due_date,
            estimated_hours=estimated_hours,
            assignee_id=assignee_id,
            actor_id=manager.id,
        )
        if created:
            counts["tasks_created"] += 1

    db.commit()
    return counts


def main() -> None:
    with SessionLocal() as db:
        counts = seed_database(db)
    print(
        "Seed complete: "
        f"{counts['orgs_created']} orgs, "
        f"{counts['users_created']} users, "
        f"{counts['projects_created']} projects, "
        f"{counts['tasks_created']} tasks created."
    )


if __name__ == "__main__":
    main()
