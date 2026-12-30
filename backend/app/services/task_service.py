from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.exceptions import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ValidationError,
)
from app.db.uow import transaction
from app.models.enums import (
    ProjectStatus,
    SortOrder,
    TaskActivityAction,
    TaskPriority,
    TaskSortBy,
    TaskStatus,
    UserRole,
)
from app.models.task import Task
from app.models.task_activity import TaskActivity
from app.models.user import User
from app.repositories.project_member_repository import ProjectMemberRepository
from app.repositories.project_repository import ProjectRepository
from app.repositories.task_activity_repository import TaskActivityRepository
from app.repositories.task_repository import TaskRepository
from app.repositories.user_repository import UserRepository
from app.schemas.common import PaginatedResponse
from app.schemas.task import TaskCreate, TaskResponse, TaskStatusUpdate, TaskUpdate


def _to_decimal_hours(value: float | None) -> Decimal | None:
    if value is None:
        return None
    return Decimal(str(round(value, 2)))


def _stringify_value(value: object) -> str | None:
    if value is None:
        return None
    if isinstance(value, Decimal):
        return format(value.normalize(), "f")
    if hasattr(value, "value"):
        return str(value.value)
    return str(value)


class TaskService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.tasks = TaskRepository(db)
        self.activities = TaskActivityRepository(db)
        self.projects = ProjectRepository(db)
        self.members = ProjectMemberRepository(db)
        self.users = UserRepository(db)

    def _validate_project_accepts_tasks(self, project_id: int, organization_id: int) -> None:
        project = self.projects.get_by_id(project_id, organization_id)
        if project is None:
            raise NotFoundError(f"Project {project_id} not found")
        if project.status == ProjectStatus.ARCHIVED:
            raise ConflictError("Cannot add tasks to an archived project")

    def _validate_assignee(
        self,
        assignee_id: int | None,
        organization_id: int,
        *,
        existing_assignee_id: int | None = None,
    ) -> User | None:
        if assignee_id is None:
            return None
        assignee = self.users.get_by_id_in_org(assignee_id, organization_id)
        if assignee is None:
            raise NotFoundError(f"Assignee user {assignee_id} not found in organization")
        if not assignee.is_active and assignee_id != existing_assignee_id:
            raise ValidationError("Cannot assign a task to an inactive user")
        return assignee

    def _get_or_404(self, task_id: int, organization_id: int) -> Task:
        task = self.tasks.get_by_id(task_id, organization_id)
        if task is None:
            raise NotFoundError("Task not found")
        return task

    def _get_editable_or_404(self, task_id: int, organization_id: int) -> Task:
        task = self._get_or_404(task_id, organization_id)
        self._ensure_project_not_archived(task)
        return task

    @staticmethod
    def _ensure_project_not_archived(task: Task) -> None:
        if task.project_is_archived:
            raise ConflictError("Tasks in an archived project are read-only")

    def list_tasks(
        self,
        *,
        organization_id: int,
        project_id: int | None = None,
        status_filter: TaskStatus | None = None,
        priority_filter: TaskPriority | None = None,
        assignee_id: int | None = None,
        unassigned: bool = False,
        search: str | None = None,
        sort_by: TaskSortBy = TaskSortBy.CREATED_AT,
        sort_order: SortOrder = SortOrder.DESC,
        limit: int = 100,
        offset: int = 0,
    ) -> PaginatedResponse[TaskResponse]:
        if unassigned and assignee_id is not None:
            raise ValidationError(
                "Cannot combine 'assignee_id' with 'unassigned=true'"
            )

        items, total = self.tasks.list_tasks(
            organization_id=organization_id,
            project_id=project_id,
            status=status_filter,
            priority=priority_filter,
            assignee_id=assignee_id,
            unassigned=unassigned,
            search=search,
            sort_by=sort_by,
            sort_order=sort_order,
            limit=limit,
            offset=offset,
        )
        return PaginatedResponse(
            items=[TaskResponse.model_validate(task) for task in items],
            total=total,
            limit=limit,
            offset=offset,
        )

    def get_task(self, task_id: int, *, organization_id: int) -> Task:
        return self._get_or_404(task_id, organization_id)

    def list_activity(self, task_id: int, *, organization_id: int) -> list[TaskActivity]:
        self._get_or_404(task_id, organization_id)
        return self.activities.list_for_task(task_id, organization_id)

    def create_task(self, payload: TaskCreate, *, current_user: User) -> Task:
        org_id = current_user.organization_id
        self._validate_project_accepts_tasks(payload.project_id, org_id)
        assignee = self._validate_assignee(payload.assignee_id, org_id)

        with transaction(self.db):
            task = self.tasks.create(
                organization_id=org_id,
                title=payload.title,
                description=payload.description,
                status=payload.status,
                priority=payload.priority,
                due_date=payload.due_date,
                estimated_hours=_to_decimal_hours(payload.estimated_hours),
                project_id=payload.project_id,
                assignee_id=payload.assignee_id,
            )
            self.activities.record(
                task_id=task.id,
                organization_id=org_id,
                actor_id=current_user.id,
                action=TaskActivityAction.CREATED,
                new_value=task.title,
            )
            if assignee is not None:
                self.members.add(
                    project_id=task.project_id,
                    user_id=assignee.id,
                    organization_id=org_id,
                )
                self.activities.record(
                    task_id=task.id,
                    organization_id=org_id,
                    actor_id=current_user.id,
                    action=TaskActivityAction.ASSIGNED,
                    field_name="assignee",
                    new_value=assignee.full_name,
                )

        return self._get_or_404(task.id, org_id)

    def update_task(
        self,
        task_id: int,
        payload: TaskUpdate,
        *,
        current_user: User,
    ) -> Task:
        org_id = current_user.organization_id
        task = self._get_editable_or_404(task_id, org_id)
        changes = payload.model_dump(exclude_unset=True)
        if not changes:
            return task

        if "estimated_hours" in changes:
            changes["estimated_hours"] = _to_decimal_hours(changes["estimated_hours"])

        previous_assignee_name = task.assignee.full_name if task.assignee else None
        next_assignee_name = previous_assignee_name
        if "assignee_id" in changes:
            next_assignee = self._validate_assignee(
                changes["assignee_id"],
                org_id,
                existing_assignee_id=task.assignee_id,
            )
            next_assignee_name = next_assignee.full_name if next_assignee else None

        before = {field: getattr(task, field) for field in changes}

        with transaction(self.db):
            self.tasks.update(task, changes)
            if changes.get("assignee_id") is not None:
                self.members.add(
                    project_id=task.project_id,
                    user_id=changes["assignee_id"],
                    organization_id=org_id,
                )
            for field, new_val in changes.items():
                old_val = before[field]
                if old_val == new_val:
                    continue
                if field == "status":
                    self.activities.record(
                        task_id=task.id,
                        organization_id=org_id,
                        actor_id=current_user.id,
                        action=TaskActivityAction.STATUS_CHANGED,
                        field_name="status",
                        old_value=_stringify_value(old_val),
                        new_value=_stringify_value(new_val),
                    )
                elif field == "assignee_id":
                    action = (
                        TaskActivityAction.UNASSIGNED
                        if new_val is None
                        else TaskActivityAction.ASSIGNED
                    )
                    self.activities.record(
                        task_id=task.id,
                        organization_id=org_id,
                        actor_id=current_user.id,
                        action=action,
                        field_name="assignee",
                        old_value=previous_assignee_name,
                        new_value=next_assignee_name,
                    )
                else:
                    self.activities.record(
                        task_id=task.id,
                        organization_id=org_id,
                        actor_id=current_user.id,
                        action=TaskActivityAction.UPDATED,
                        field_name=field,
                        old_value=_stringify_value(old_val),
                        new_value=_stringify_value(new_val),
                    )

        return self._get_or_404(task_id, org_id)

    def update_task_status(
        self,
        task_id: int,
        payload: TaskStatusUpdate,
        *,
        current_user: User,
    ) -> Task:
        org_id = current_user.organization_id
        task = self._get_or_404(task_id, org_id)

        if current_user.role == UserRole.EMPLOYEE and task.assignee_id != current_user.id:
            raise ForbiddenError(
                "Employees can only update status for their own assigned tasks"
            )

        self._ensure_project_not_archived(task)

        if task.status == payload.status:
            return task

        old_status = task.status
        with transaction(self.db):
            self.tasks.update(task, {"status": payload.status})
            self.activities.record(
                task_id=task.id,
                organization_id=org_id,
                actor_id=current_user.id,
                action=TaskActivityAction.STATUS_CHANGED,
                field_name="status",
                old_value=old_status.value,
                new_value=payload.status.value,
            )

        return self._get_or_404(task_id, org_id)

    def delete_task(self, task_id: int, *, organization_id: int) -> None:
        task = self._get_editable_or_404(task_id, organization_id)
        with transaction(self.db):
            self.tasks.delete(task)
