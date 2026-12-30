import { useId } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, RotateCcw, Trash2, X } from 'lucide-react'
import { useDrawer } from '../hooks/useDrawer'
import {
  useAddIssueComment,
  useDeleteIssueComment,
  useIssueActivity,
  useIssueComments,
} from '../hooks/useIssues'
import { useAuth } from '../lib/auth'
import {
  formatDate,
  ISSUE_SEVERITY_LABELS,
  ISSUE_STATUS_LABELS,
  ISSUE_STATUSES,
} from '../lib/format'
import type { Issue, IssueActivity, IssueSeverity, IssueStatus } from '../types/api'
import { ActivityLog } from './ActivityLog'
import { IssueStatusBadge, SeverityBadge } from './Badges'
import { CommentThread } from './CommentThread'

interface IssueDetailDrawerProps {
  issue: Issue
  isSaving: boolean
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
  onStatusChange: (status: IssueStatus) => void
}

const isFinished = (status: string | null) => status === 'resolved' || status === 'closed'

function describeActivity(entry: IssueActivity): string {
  const actor = entry.actor?.full_name ?? 'Removed user'
  switch (entry.action) {
    case 'created':
      return `${actor} raised this issue`
    case 'status_changed':
      return isFinished(entry.old_value) && !isFinished(entry.new_value)
        ? `${actor} reopened this issue as ${ISSUE_STATUS_LABELS[entry.new_value as IssueStatus]}`
        : `${actor} changed status from ${ISSUE_STATUS_LABELS[entry.old_value as IssueStatus]} to ${ISSUE_STATUS_LABELS[entry.new_value as IssueStatus]}`
    case 'assigned':
      return `${actor} assigned this to ${entry.new_value}`
    case 'unassigned':
      return `${actor} unassigned ${entry.old_value}`
    default:
      if (entry.field_name === 'severity') {
        return `${actor} changed severity from ${ISSUE_SEVERITY_LABELS[entry.old_value as IssueSeverity]} to ${ISSUE_SEVERITY_LABELS[entry.new_value as IssueSeverity]}`
      }
      if (entry.field_name === 'task') {
        return entry.new_value
          ? `${actor} linked the task "${entry.new_value}"`
          : `${actor} removed the link to a task`
      }
      return `${actor} updated the ${entry.field_name}`
  }
}

const headingClass = 'text-[11px] font-semibold tracking-wide text-stone-500 uppercase'

export function IssueDetailDrawer({
  issue,
  isSaving,
  onClose,
  onEdit,
  onDelete,
  onStatusChange,
}: IssueDetailDrawerProps) {
  const titleId = useId()
  const { user, isAdmin, isManagerOrAdmin } = useAuth()
  const activity = useIssueActivity(issue.id)
  const comments = useIssueComments(issue.id)
  const addComment = useAddIssueComment(issue.id)
  const deleteComment = useDeleteIssueComment(issue.id)
  useDrawer(true, onClose)

  const isReadOnly = issue.project_is_archived
  const canEdit =
    !isReadOnly &&
    (isManagerOrAdmin || issue.reporter?.id === user?.id || issue.assignee?.id === user?.id)

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-stone-900/35 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <aside className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-stone-100 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <SeverityBadge severity={issue.severity} />
              <IssueStatusBadge status={issue.status} />
              <span className="text-xs text-stone-500">Issue #{issue.id}</span>
            </div>
            <h2 id={titleId} className="mt-2 text-lg font-semibold break-words text-stone-900">
              {issue.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-600"
            aria-label="Close issue details"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {isReadOnly && (
            <p className="rounded-xl border border-stone-200 bg-stone-100 px-4 py-3 text-xs text-stone-600">
              This issue is read-only because its project is archived.
            </p>
          )}

          <dl className="grid grid-cols-1 gap-4 rounded-2xl border border-stone-100 bg-stone-50/70 p-4 text-sm text-stone-800 sm:grid-cols-2">
            <div>
              <dt className={headingClass}>Status</dt>
              <dd className="mt-1.5">
                {canEdit ? (
                  <select
                    aria-label="Change issue status"
                    value={issue.status}
                    disabled={isSaving}
                    onChange={(e) => onStatusChange(e.target.value as IssueStatus)}
                    className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-800 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
                  >
                    {ISSUE_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {ISSUE_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                ) : (
                  ISSUE_STATUS_LABELS[issue.status]
                )}
              </dd>
            </div>
            <div>
              <dt className={headingClass}>Assignee</dt>
              <dd className="mt-1.5">{issue.assignee?.full_name ?? 'Unassigned'}</dd>
            </div>
            <div>
              <dt className={headingClass}>Reported by</dt>
              <dd className="mt-1.5">
                {issue.reporter?.full_name ?? 'Removed user'}
                <span className="block text-xs text-stone-500">{formatDate(issue.created_at)}</span>
              </dd>
            </div>
            <div>
              <dt className={headingClass}>Related task</dt>
              <dd className="mt-1.5">
                {issue.task ? (
                  <Link
                    to={`/projects/${issue.project_id}?task=${issue.task.id}`}
                    className="font-medium text-orange-800 hover:underline"
                  >
                    {issue.task.title}
                  </Link>
                ) : (
                  'None'
                )}
              </dd>
            </div>
          </dl>

          <section>
            <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">
              Description
            </h3>
            <p className="mt-2 text-sm leading-relaxed break-words whitespace-pre-wrap text-stone-700">
              {issue.description || 'No description provided.'}
            </p>
          </section>

          <CommentThread
            comments={comments.data}
            isError={comments.isError}
            isReadOnly={isReadOnly}
            isSaving={addComment.isPending}
            onAdd={addComment.mutateAsync}
            onDelete={deleteComment.mutateAsync}
          />

          <ActivityLog
            entries={activity.data}
            isLoading={activity.isLoading}
            describe={describeActivity}
          />
        </div>

        {canEdit && (
          <footer className="flex items-center justify-end gap-2 border-t border-stone-100 px-6 py-3.5">
            {isAdmin && (
              <button
                type="button"
                onClick={onDelete}
                className="mr-auto inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
            {isFinished(issue.status) && (
              <button
                type="button"
                onClick={() => onStatusChange('open')}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reopen
              </button>
            )}
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-stone-800"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Issue
            </button>
          </footer>
        )}
      </aside>
    </div>
  )
}
