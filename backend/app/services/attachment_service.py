from pathlib import PurePosixPath
from typing import BinaryIO

from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.core.file_storage import delete_files, read_file, save_file
from app.db.uow import transaction
from app.models.attachment import Attachment
from app.models.enums import AuditCategory, ProjectStatus, UserRole
from app.models.project import Project
from app.models.user import User
from app.repositories.attachment_repository import AttachmentRepository
from app.repositories.project_member_repository import ProjectMemberRepository
from app.repositories.project_repository import ProjectRepository
from app.repositories.task_activity_repository import TaskActivityRepository
from app.repositories.task_repository import TaskRepository
from app.services.audit_log_service import AuditLogService
from app.services.notification_service import NotificationService

MAX_FILE_MB = 10
MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024

EXTENSIONS_BY_TYPE = {
    "application/pdf": {".pdf"},
    "image/gif": {".gif"},
    "image/jpeg": {".jpg", ".jpeg"},
    "image/png": {".png"},
    "image/webp": {".webp"},
}


def detect_content_type(head: bytes) -> str | None:
    """Work out the type from the first bytes. The type the browser sends can be faked."""
    if head.startswith(b"%PDF-"):
        return "application/pdf"
    if head.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if head.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if head.startswith(b"RIFF") and head[8:12] == b"WEBP":
        return "image/webp"
    return None


def clean_file_name(name: str) -> str:
    """Drop folders and control characters, and shorten long names but keep the extension."""
    name = PurePosixPath(name.replace("\\", "/")).name
    name = "".join(char for char in name if char.isprintable()).strip()
    extension = PurePosixPath(name).suffix
    return name[: 255 - len(extension)].removesuffix(extension) + extension


class AttachmentService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.attachments = AttachmentRepository(db)
        self.projects = ProjectRepository(db)
        self.members = ProjectMemberRepository(db)
        self.tasks = TaskRepository(db)
        self.activities = TaskActivityRepository(db)
        self.notifications = NotificationService(db)
        self.audit = AuditLogService(db)

    def _get_project(
        self, project_id: int | None, task_id: int | None, organization_id: int
    ) -> Project:
        if (project_id is None) == (task_id is None):
            raise ValidationError("Send either 'project_id' or 'task_id'")
        if task_id is not None:
            task = self.tasks.get_by_id(task_id, organization_id)
            if task is None:
                raise NotFoundError("Task not found")
            project_id = task.project_id
        project = self.projects.get_by_id(project_id, organization_id)
        if project is None:
            raise NotFoundError("Project not found")
        return project

    def _get_or_404(self, attachment_id: int, organization_id: int) -> Attachment:
        attachment = self.attachments.get_by_id(attachment_id, organization_id)
        if attachment is None:
            raise NotFoundError("File not found")
        return attachment

    def list_attachments(
        self, *, project_id: int | None, task_id: int | None, organization_id: int
    ) -> list[Attachment]:
        project = self._get_project(project_id, task_id, organization_id)
        return self.attachments.list_attachments(
            project_id=project.id, task_id=task_id, organization_id=organization_id
        )

    def upload(
        self,
        source: BinaryIO,
        *,
        file_name: str,
        size: int,
        project_id: int | None,
        task_id: int | None,
        current_user: User,
    ) -> Attachment:
        org_id = current_user.organization_id
        project = self._get_project(project_id, task_id, org_id)
        if current_user.role == UserRole.EMPLOYEE and not any(
            member.user_id == current_user.id
            for member in self.members.list_for_project(project.id, org_id)
        ):
            raise ForbiddenError("Only project members can upload files")
        if project.status == ProjectStatus.ARCHIVED:
            raise ConflictError("Cannot upload files to an archived project")

        if size == 0:
            raise ValidationError("The file is empty")
        if size > MAX_FILE_BYTES:
            raise ValidationError(f"Files can be at most {MAX_FILE_MB} MB")
        content_type = detect_content_type(source.read(16))
        if content_type is None:
            raise ValidationError("Only PDF, PNG, JPEG, GIF and WebP files can be uploaded")
        file_name = clean_file_name(file_name)
        if PurePosixPath(file_name).suffix.lower() not in EXTENSIONS_BY_TYPE[content_type]:
            raise ValidationError("The file extension does not match the file's content")

        storage_key = save_file(source, content_type)
        attachment = Attachment(
            organization_id=org_id,
            project_id=project.id,
            task_id=task_id,
            uploaded_by_id=current_user.id,
            file_name=file_name,
            content_type=content_type,
            size_bytes=size,
            storage_key=storage_key,
        )
        try:
            with transaction(self.db):
                self.attachments.add(attachment)
                self._notify_upload(attachment, project, current_user)
                self.audit.record(
                    current_user,
                    AuditCategory.FILE,
                    f'uploaded the file "{file_name}" to the project "{project.name}"',
                    project_id=attachment.project_id,
                )
        except Exception:
            delete_files([storage_key])
            raise
        return attachment

    def _notify_upload(self, attachment: Attachment, project: Project, actor: User) -> None:
        """Tell the people on the task, or every member for a file on the project itself."""
        task = None
        if attachment.task_id is None:
            members = self.members.list_for_project(project.id, project.organization_id)
            recipient_ids = [member.user_id for member in members]
        else:
            task = self.tasks.get_by_id(attachment.task_id, project.organization_id)
            recipient_ids = [
                task.assignee_id if task is not None else None,
                self.activities.get_creator_id(attachment.task_id),
                project.owner_id,
            ]
        self.notifications.file_uploaded(
            attachment.file_name,
            recipient_ids=recipient_ids,
            actor=actor,
            project=project,
            task=task,
        )

    def get_file(self, attachment_id: int, *, organization_id: int) -> tuple[Attachment, bytes]:
        attachment = self._get_or_404(attachment_id, organization_id)
        content = read_file(attachment.storage_key)
        if content is None:
            raise NotFoundError("This file is missing from storage")
        return attachment, content

    def delete(self, attachment_id: int, *, current_user: User) -> None:
        org_id = current_user.organization_id
        attachment = self._get_or_404(attachment_id, org_id)
        if (
            current_user.role == UserRole.EMPLOYEE
            and attachment.uploaded_by_id != current_user.id
        ):
            raise ForbiddenError("Employees can only delete files they uploaded")
        project = self.projects.get_by_id(attachment.project_id, org_id)
        if project is not None and project.status == ProjectStatus.ARCHIVED:
            raise ConflictError("Files in an archived project cannot be deleted")
        storage_key = attachment.storage_key
        with transaction(self.db):
            self.audit.record(
                current_user,
                AuditCategory.FILE,
                f'deleted the file "{attachment.file_name}"',
                project_id=attachment.project_id,
            )
            self.attachments.delete(attachment)
        # Only after the commit, so a failed delete never leaves a row without its file.
        delete_files([storage_key])
