import { useEffect, useState, type FormEvent } from 'react'
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
} from '../lib/format'
import type { Task, TaskPriority, TaskStatus, TaskUpdatePayload, UserSummary } from '../types/api'
import { Modal } from './Modal'

interface TaskFormModalProps {
  open: boolean
  onClose: () => void
  onSubmit: (payload: TaskUpdatePayload & { title: string }) => Promise<void>
  users: UserSummary[]
  initialTask?: Task | null
  defaultStatus?: TaskStatus
  isSubmitting?: boolean
}

export function TaskFormModal({
  open,
  onClose,
  onSubmit,
  users,
  initialTask,
  defaultStatus = 'todo',
  isSubmitting = false,
}: TaskFormModalProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<TaskStatus>(defaultStatus)
  const [priority, setPriority] = useState<TaskPriority>('medium')
  const [dueDate, setDueDate] = useState('')
  const [estimatedHours, setEstimatedHours] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setTitle(initialTask?.title ?? '')
    setDescription(initialTask?.description ?? '')
    setStatus(initialTask?.status ?? defaultStatus)
    setPriority(initialTask?.priority ?? 'medium')
    setDueDate(initialTask?.due_date ?? '')
    setEstimatedHours(
      initialTask?.estimated_hours !== null && initialTask?.estimated_hours !== undefined
        ? String(initialTask.estimated_hours)
        : '',
    )
    setAssigneeId(initialTask?.assignee_id ? String(initialTask.assignee_id) : '')
    setError(null)
  }, [open, initialTask, defaultStatus])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (title.trim().length < 2) {
      setError('Task title must be at least 2 characters.')
      return
    }
    let parsedEstimate: number | null = null
    if (estimatedHours.trim() !== '') {
      const value = Number(estimatedHours)
      if (!Number.isFinite(value) || value <= 0 || value > 1000) {
        setError('Estimated time must be between 0.01 and 1000 hours.')
        return
      }
      parsedEstimate = Math.round(value * 100) / 100
    }
    setError(null)
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim() ? description.trim() : null,
        status,
        priority,
        due_date: dueDate ? dueDate : null,
        estimated_hours: parsedEstimate,
        assignee_id: assigneeId ? Number(assigneeId) : null,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save task.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialTask ? 'Edit Task' : 'New Task'}
      description={initialTask ? 'Update task details or reassign.' : 'Add a new task to this project.'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="task-title" className="block text-sm font-medium text-stone-700">
            Title
          </label>
          <input
            id="task-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Implement search filter"
            className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="task-desc" className="block text-sm font-medium text-stone-700">
            Description
          </label>
          <textarea
            id="task-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add acceptance criteria or context..."
            className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="task-status" className="block text-sm font-medium text-stone-700">
              Status
            </label>
            <select
              id="task-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
            >
              {TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {TASK_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="task-priority" className="block text-sm font-medium text-stone-700">
              Priority
            </label>
            <select
              id="task-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
            >
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {TASK_PRIORITY_LABELS[p]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="task-assignee" className="block text-sm font-medium text-stone-700">
              Assignee
            </label>
            <select
              id="task-assignee"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
            >
              <option value="">Unassigned</option>
              {users.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="task-due" className="block text-sm font-medium text-stone-700">
              Due date
            </label>
            <input
              id="task-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="task-estimate" className="block text-sm font-medium text-stone-700">
              Est. hours
            </label>
            <input
              id="task-estimate"
              type="number"
              min="0.25"
              max="1000"
              step="0.25"
              value={estimatedHours}
              onChange={(e) => setEstimatedHours(e.target.value)}
              placeholder="e.g. 2.5"
              className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800 disabled:opacity-60"
          >
            {isSubmitting ? 'Saving...' : initialTask ? 'Save Changes' : 'Create Task'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
