import { useEffect, useState, type FormEvent } from 'react'
import { useProjectBoard } from '../hooks/useProjectBoard'
import { ISSUE_SEVERITIES, ISSUE_SEVERITY_LABELS } from '../lib/format'
import type { BoardFilters, Issue, IssueFormValues, IssueSeverity, ProjectMember } from '../types/api'
import { Modal } from './Modal'

interface IssueFormModalProps {
  open: boolean
  projectId: number
  members: ProjectMember[]
  initialIssue: Issue | null
  isSubmitting: boolean
  onClose: () => void
  onSubmit: (values: IssueFormValues) => Promise<void>
}

const ALL_TASKS: BoardFilters = {}
const inputClass =
  'mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none'
const labelClass = 'block text-sm font-medium text-stone-700'

export function IssueFormModal({
  open,
  projectId,
  members,
  initialIssue,
  isSubmitting,
  onClose,
  onSubmit,
}: IssueFormModalProps) {
  const { data: tasks = [] } = useProjectBoard(projectId, ALL_TASKS, open)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [severity, setSeverity] = useState<IssueSeverity>('medium')
  const [assigneeId, setAssigneeId] = useState('')
  const [taskId, setTaskId] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setTitle(initialIssue?.title ?? '')
    setDescription(initialIssue?.description ?? '')
    setSeverity(initialIssue?.severity ?? 'medium')
    setAssigneeId(initialIssue?.assignee ? String(initialIssue.assignee.id) : '')
    setTaskId(initialIssue?.task ? String(initialIssue.task.id) : '')
    setError(null)
  }, [open, initialIssue])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (title.trim().length < 2) {
      setError('Issue title must be at least 2 characters.')
      return
    }
    setError(null)
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim() || null,
        severity,
        assignee_id: assigneeId ? Number(assigneeId) : null,
        task_id: taskId ? Number(taskId) : null,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save issue.')
    }
  }

  // Someone who has left the project can still be shown as the current assignee.
  const people = members.map((member) => member.user).filter((user) => user.is_active)
  const currentAssignee = initialIssue?.assignee
  if (currentAssignee && !people.some((user) => user.id === currentAssignee.id)) {
    people.push(currentAssignee)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialIssue ? 'Edit Issue' : 'New Issue'}
      description={initialIssue ? undefined : 'Report a problem in this project.'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        <div>
          <label htmlFor="issue-title" className={labelClass}>
            Title
          </label>
          <input
            id="issue-title"
            type="text"
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Search ignores the status filter"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="issue-description" className={labelClass}>
            Description
          </label>
          <textarea
            id="issue-description"
            rows={4}
            maxLength={5000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What happened, and how can someone see it again?"
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="issue-severity" className={labelClass}>
              Severity
            </label>
            <select
              id="issue-severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
              className={inputClass}
            >
              {ISSUE_SEVERITIES.map((value) => (
                <option key={value} value={value}>
                  {ISSUE_SEVERITY_LABELS[value]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="issue-assignee" className={labelClass}>
              Assignee
            </label>
            <select
              id="issue-assignee"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className={inputClass}
            >
              <option value="">Unassigned</option>
              {people.map((user) => (
                <option key={user.id} value={String(user.id)}>
                  {user.full_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="issue-task" className={labelClass}>
            Related task (optional)
          </label>
          <select
            id="issue-task"
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
            className={inputClass}
          >
            <option value="">No task</option>
            {tasks.map((task) => (
              <option key={task.id} value={String(task.id)}>
                {task.title}
              </option>
            ))}
          </select>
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
            {isSubmitting ? 'Saving...' : initialIssue ? 'Save Changes' : 'Raise Issue'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
