import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { ExternalLink, FileText, Image, Paperclip, Upload } from 'lucide-react'
import {
  fetchAttachmentFile,
  useAttachments,
  useDeleteAttachment,
  useUploadAttachment,
  type AttachmentTarget,
} from '../hooks/useAttachments'
import { useProjectMembers } from '../hooks/useProjectMembers'
import { useAuth } from '../lib/auth'
import { downloadBlob, formatFileSize, formatRelativeTime } from '../lib/format'
import { useToast } from '../lib/toast'
import type { Attachment } from '../types/api'

const MAX_FILE_MB = 10
const ACCEPTED_FILES = '.pdf,.png,.jpg,.jpeg,.gif,.webp'
const isImage = (file: Attachment) => file.content_type.startsWith('image/')
const actionClass = 'text-xs font-semibold text-stone-600 hover:text-stone-900 disabled:opacity-50'

function ImagePreview({ attachment }: { attachment: Attachment }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  // The file needs the login token, so it is fetched here instead of by the <img> tag.
  useEffect(() => {
    let isCurrent = true
    let objectUrl: string | null = null
    fetchAttachmentFile(attachment.id)
      .then((blob) => {
        if (!isCurrent) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(() => isCurrent && setFailed(true))
    return () => {
      isCurrent = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [attachment.id])

  if (failed) return <p className="mt-2 text-xs text-rose-700">Could not open the file.</p>
  if (!url) return <p className="mt-2 text-xs text-stone-500">Opening file...</p>
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="group mt-2 block space-y-1.5 rounded-lg"
    >
      <img
        src={url}
        alt={`Preview of ${attachment.file_name}`}
        className="max-h-80 w-full rounded-lg border border-stone-200 bg-stone-50 object-contain group-hover:border-orange-300"
      />
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-800 group-hover:underline">
        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        Open full size in a new tab
      </span>
    </a>
  )
}

interface AttachmentListProps {
  projectId: number
  /** Leave out for the project's own files. */
  taskId?: number
  isReadOnly: boolean
}

export function AttachmentList({ projectId, taskId, isReadOnly }: AttachmentListProps) {
  const target: AttachmentTarget =
    taskId === undefined ? { project_id: projectId } : { task_id: taskId }
  const { user, isManagerOrAdmin } = useAuth()
  const { showToast } = useToast()
  const { data: files, isError } = useAttachments(target)
  const { data: members } = useProjectMembers(projectId)
  const upload = useUploadAttachment(target)
  const deleteFile = useDeleteAttachment(target)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [previewId, setPreviewId] = useState<number | null>(null)

  const canUpload =
    !isReadOnly &&
    (isManagerOrAdmin || Boolean(members?.some((member) => member.user.id === user?.id)))

  const showError = (error: unknown, fallback: string) =>
    showToast(error instanceof Error ? error.message : fallback, 'error')

  const handleChoose = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    // Lets the same file be chosen again after an error.
    e.target.value = ''
    if (!file) return
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      showToast(`Files can be at most ${MAX_FILE_MB} MB`, 'error')
      return
    }
    try {
      await upload.mutateAsync(file)
      showToast(`Uploaded "${file.name}"`)
    } catch (err) {
      showError(err, 'Failed to upload the file')
    }
  }

  const handleOpenInTab = async (file: Attachment) => {
    // Opened before the file is fetched, because browsers block tabs that open later.
    const tab = window.open('', '_blank')
    if (!tab) {
      showToast('Allow pop-ups for this site to view PDFs', 'error')
      return
    }
    try {
      // The address must keep working while the tab is open, so it is not revoked.
      tab.location.href = URL.createObjectURL(await fetchAttachmentFile(file.id))
    } catch (err) {
      tab.close()
      showError(err, 'Failed to open the file')
    }
  }

  const handleDownload = async (file: Attachment) => {
    try {
      downloadBlob(await fetchAttachmentFile(file.id), file.file_name)
    } catch (err) {
      showError(err, 'Failed to download the file')
    }
  }

  const handleDelete = async (file: Attachment) => {
    if (!window.confirm(`Delete "${file.file_name}"? This cannot be undone.`)) return
    try {
      await deleteFile.mutateAsync(file.id)
    } catch (err) {
      showError(err, 'Failed to delete the file')
    }
  }

  return (
    <section>
      <div className="flex items-center gap-2">
        <Paperclip className="h-4 w-4 text-orange-700" />
        <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">
          Files{files && files.length > 0 ? ` (${files.length})` : ''}
        </h3>
        {canUpload && (
          <>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_FILES}
              onChange={handleChoose}
              aria-label="Choose a file to upload"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={upload.isPending}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {upload.isPending ? 'Uploading...' : 'Upload'}
            </button>
          </>
        )}
      </div>

      {isError && <p className="mt-3 text-xs text-rose-700">Could not load files.</p>}
      {files?.length === 0 && (
        <p className="mt-3 text-xs text-stone-500">
          No files yet.{canUpload && ` PDF or image, up to ${MAX_FILE_MB} MB.`}
        </p>
      )}

      <ul className="mt-2 divide-y divide-stone-100">
        {files?.map((file) => {
          const Icon = isImage(file) ? Image : FileText
          return (
            <li key={file.id} className="py-2.5">
              <div className="flex items-start gap-2.5">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium break-words text-stone-900">
                    {file.file_name}
                  </p>
                  <p className="text-xs text-stone-500">
                    {file.content_type.split('/')[1].toUpperCase()},{' '}
                    {formatFileSize(file.size_bytes)}, uploaded by{' '}
                    {file.uploaded_by?.full_name ?? 'a removed user'}{' '}
                    {formatRelativeTime(file.created_at)}
                  </p>
                  <div className="mt-1 flex gap-3">
                    <button
                      type="button"
                      aria-expanded={isImage(file) ? previewId === file.id : undefined}
                      aria-label={`View ${file.file_name}`}
                      onClick={() => {
                        if (isImage(file)) setPreviewId(previewId === file.id ? null : file.id)
                        else handleOpenInTab(file)
                      }}
                      className={actionClass}
                    >
                      {previewId === file.id ? 'Hide' : 'View'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Download ${file.file_name}`}
                      onClick={() => handleDownload(file)}
                      className={actionClass}
                    >
                      Download
                    </button>
                    {!isReadOnly && (isManagerOrAdmin || file.uploaded_by?.id === user?.id) && (
                      <button
                        type="button"
                        aria-label={`Delete ${file.file_name}`}
                        onClick={() => handleDelete(file)}
                        disabled={deleteFile.isPending}
                        className="text-xs font-semibold text-rose-700 hover:text-rose-900 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
              {previewId === file.id && <ImagePreview attachment={file} />}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
