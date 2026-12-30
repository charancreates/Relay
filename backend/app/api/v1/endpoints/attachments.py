from urllib.parse import quote

from fastapi import APIRouter, Depends, Form, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.attachment import Attachment
from app.models.user import User
from app.schemas.attachment import AttachmentResponse
from app.services.attachment_service import AttachmentService

router = APIRouter()


@router.get("", response_model=list[AttachmentResponse])
def list_attachments(
    project_id: int | None = Query(default=None, ge=1),
    task_id: int | None = Query(default=None, ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[Attachment]:
    return AttachmentService(db).list_attachments(
        project_id=project_id,
        task_id=task_id,
        organization_id=current_user.organization_id,
    )


@router.post("", response_model=AttachmentResponse, status_code=status.HTTP_201_CREATED)
def upload_attachment(
    file: UploadFile,
    project_id: int | None = Form(default=None, ge=1),
    task_id: int | None = Form(default=None, ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Attachment:
    return AttachmentService(db).upload(
        file.file,
        file_name=file.filename or "",
        size=file.size or 0,
        project_id=project_id,
        task_id=task_id,
        current_user=current_user,
    )


@router.get("/{attachment_id}/file", response_class=Response)
def download_attachment(
    attachment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    attachment, content = AttachmentService(db).get_file(
        attachment_id, organization_id=current_user.organization_id
    )
    return Response(
        content,
        media_type=attachment.content_type,
        headers={
            "Content-Disposition": f"attachment; filename*=utf-8''{quote(attachment.file_name)}",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete("/{attachment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_attachment(
    attachment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    AttachmentService(db).delete(attachment_id, current_user=current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
