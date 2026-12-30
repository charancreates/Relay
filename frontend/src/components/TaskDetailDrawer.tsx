import { useEffect, useId, useRef } from 'react'
import {
  AlertCircle,
  Calendar,
  Clock,
  History,
  Loader2,
  Pencil,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react'
import { useTaskActivity } from '../hooks/useTasks'
import {
  formatDate,
  formatEstimate,
  formatRelativeTime,
  getInitials,
  isTaskDueSoon,
  isTaskOverdue,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
} from '../lib/format'
import type { Task, TaskActivity, TaskStatus } from '../types/api'
import { AttachmentList } from './AttachmentList'
import { PriorityBadge, TaskStatusBadge } from './Badges'
import { TaskComments } from './TaskComments'

interface TaskDetailDrawerProps {
  task: Task | null
  canManageTasks: boolean
  currentUserId: number
  onClose: () => void
  onStatusChange: (taskId: number, status: TaskStatus) => void
  onEdit: (task: Task) => void
  onDelete: (task: Task) => void
}

function formatActivityText(entry: TaskActivity): string {
  const actor = entry.actor?.full_name ?? 'Someone'
  switch (entry.action) {
    case 'created':
      return `${actor} created this task`
    case 'status_changed': {
      const fromLabel =
        entry.old_value && entry.old_value in TASK_STATUS_LABELS
          ? TASK_STATUS_LABELS[entry.old_value as TaskStatus]
          : entry.old_value
      const toLabel =
        entry.new_value && entry.new_value in TASK_STATUS_LABELS
          ? TASK_STATUS_LABELS[entry.new_value as TaskStatus]
          : entry.new_value
      return `${actor} moved status from ${fromLabel ?? '—'} to ${toLabel ?? '—'}`
    }
    case 'assigned':
      return `${actor} assigned to ${entry.new_value ?? 'someone'}`
    case 'unassigned':
      return `${actor} unassigned ${entry.old_value ?? 'previous owner'}`
    case 'updated':
      if (entry.field_name === 'estimated_hours') {
        const oldEst = entry.old_value ? formatEstimate(Number(entry.old_value), 'none') : 'none'
        const newEst = entry.new_value ? formatEstimate(Number(entry.new_value), 'none') : 'none'
        return `${actor} updated estimate from ${oldEst} to ${newEst}`
      }
      return `${actor} updated ${entry.field_name ?? 'task'}`
    default:
      return `${actor} updated ${entry.field_name ?? 'task'}`
  }
}

export function TaskDetailDrawer({
  task,
  canManageTasks,
  currentUserId,
  onClose,
  onStatusChange,
  onEdit,
  onDelete,
}: TaskDetailDrawerProps) {
  const titleId = useId()
  const onCloseRef = useRef(onClose)
  const isOpen = Boolean(task)
  const { data: activity = [], isLoading: activityLoading } = useTaskActivity(task?.id ?? null)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('keydown', handleKey)
      document.body.style.overflow = previousOverflow
    }
  }, [isOpen])

  if (!task) return null

  const isReadOnly = task.project_is_archived
  const canChangeStatus =
    !isReadOnly && (canManageTasks || task.assignee_id === currentUserId)
  const overdue = isTaskOverdue(task)
  const dueSoon = isTaskDueSoon(task)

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
            <div className="flex flex-wrap items-center gap-2">
              <PriorityBadge priority={task.priority} />
              {overdue && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200 ring-inset">
                  <AlertCircle className="h-3 w-3" />
                  Overdue
                </span>
              )}
              {dueSoon && !overdue && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200 ring-inset">
                  <Clock className="h-3 w-3" />
                  Due soon
                </span>
              )}
            </div>
            <h2 id={titleId} className="mt-2 text-lg font-semibold text-stone-900">
              {task.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-600"
            aria-label="Close task details"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {isReadOnly && (
            <p className="rounded-xl border border-stone-200 bg-stone-100 px-4 py-3 text-xs text-stone-600">
              This task is read-only because its project is archived.
            </p>
          )}

          {/* Quick metadata */}
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-stone-100 bg-stone-50/70 p-4 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                Status
              </p>
              <div className="mt-1.5">
                {canChangeStatus ? (
                  <select
                    aria-label="Change task status"
                    value={task.status}
                    onChange={(e) => onStatusChange(task.id, e.target.value as TaskStatus)}
                    className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-800 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
                  >
                    {TASK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {TASK_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <TaskStatusBadge status={task.status} />
                )}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                Due Date
              </p>
              <p
                className={`mt-2 inline-flex items-center gap-1.5 text-xs font-medium ${
                  overdue ? 'text-rose-700' : 'text-stone-700'
                }`}
              >
                <Calendar className="h-3.5 w-3.5 text-stone-400" />
                {formatDate(task.due_date)}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                Estimated Time
              </p>
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-stone-700">
                <Clock className="h-3.5 w-3.5 text-stone-400" />
                {formatEstimate(task.estimated_hours)}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                Assignee
              </p>
              {task.assignee ? (
                <div className="mt-1.5 flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-stone-200/85 text-[10px] font-semibold text-stone-700 ring-1 ring-stone-300/60">
                    {getInitials(task.assignee.full_name)}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-stone-900">{task.assignee.full_name}</p>
                    <p className="text-xs text-stone-500">{task.assignee.email}</p>
                  </div>
                </div>
              ) : (
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-stone-500 italic">
                  <UserIcon className="h-3.5 w-3.5" />
                  Unassigned
                </p>
              )}
            </div>
          </div>

          {/* Description */}
          <section>
            <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">
              Description
            </h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-stone-700">
              {task.description || 'No description provided.'}
            </p>
          </section>

          <AttachmentList
            key={`files-${task.id}`}
            projectId={task.project_id}
            taskId={task.id}
            isReadOnly={isReadOnly}
          />

          <TaskComments key={task.id} taskId={task.id} isReadOnly={isReadOnly} />

          {/* Activity Log */}
          <section>
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-orange-700" />
              <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">
                Activity
              </h3>
            </div>

            {activityLoading ? (
              <div className="mt-3 flex items-center gap-2 text-xs text-stone-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-700" />
                Loading history...
              </div>
            ) : activity.length === 0 ? (
              <p className="mt-3 text-xs text-stone-400">No activity recorded yet.</p>
            ) : (
              <ol className="mt-3 space-y-3 border-l-2 border-stone-100 pl-4">
                {activity.map((entry) => (
                  <li key={entry.id} className="relative text-xs">
                    <span className="absolute top-1 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-white bg-orange-500" />
                    <p className="font-medium text-stone-800">{formatActivityText(entry)}</p>
                    <p className="mt-0.5 text-[11px] text-stone-400">
                      {formatRelativeTime(entry.created_at)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        {canManageTasks && !isReadOnly && (
          <footer className="flex items-center justify-between gap-2 border-t border-stone-100 px-6 py-3.5">
            <button
              type="button"
              onClick={() => onDelete(task)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
            <button
              type="button"
              onClick={() => onEdit(task)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-stone-800"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Task
            </button>
          </footer>
        )}
      </aside>
    </div>
  )
}
