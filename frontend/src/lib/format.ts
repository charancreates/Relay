import type {
  IssueSeverity,
  IssueStatus,
  ProjectStatus,
  Task,
  TaskPriority,
  TaskStatus,
  UserRole,
} from '../types/api'

export const TASK_STATUSES: TaskStatus[] = ['todo', 'in_progress', 'review', 'done']
export const TASK_PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent']
// Archiving has its own action, so it is not a status people can pick.
export const EDITABLE_PROJECT_STATUSES: ProjectStatus[] = ['active', 'completed']

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  review: 'Review',
  done: 'Completed',
}

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}

export const ISSUE_SEVERITIES: IssueSeverity[] = ['critical', 'high', 'medium', 'low']
export const ISSUE_STATUSES: IssueStatus[] = ['open', 'in_progress', 'resolved', 'closed']

export const ISSUE_SEVERITY_LABELS: Record<IssueSeverity, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

export const ISSUE_STATUS_LABELS: Record<IssueStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  closed: 'Closed',
}

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'Active',
  completed: 'Completed',
  archived: 'Archived',
}

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  manager: 'Manager',
  employee: 'Employee',
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function formatDate(dateStr: string | null): string {
  if (!dateStr) return 'No due date'
  const date = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`)
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function formatRelativeTime(isoString: string): string {
  const timestamp = new Date(isoString).getTime()
  const diffSeconds = Math.round((Date.now() - timestamp) / 1000)
  if (Math.abs(diffSeconds) < 60) return 'just now'
  const diffMinutes = Math.round(diffSeconds / 60)
  if (Math.abs(diffMinutes) < 60) return `${diffMinutes}m ago`
  const diffHours = Math.round(diffMinutes / 60)
  if (Math.abs(diffHours) < 24) return `${diffHours}h ago`
  const diffDays = Math.round(diffHours / 24)
  if (Math.abs(diffDays) < 30) return `${diffDays}d ago`
  return formatDate(isoString)
}

function getTodayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isTaskOverdue(task: Pick<Task, 'due_date' | 'status'>): boolean {
  if (!task.due_date || task.status === 'done') return false
  return task.due_date < getTodayIso()
}

export function isTaskDueSoon(task: Pick<Task, 'due_date' | 'status'>): boolean {
  if (!task.due_date || task.status === 'done') return false
  const today = getTodayIso()
  if (task.due_date < today) return false
  const dueMs = new Date(`${task.due_date}T00:00:00`).getTime()
  const todayMs = new Date(`${today}T00:00:00`).getTime()
  const diffDays = (dueMs - todayMs) / (1000 * 60 * 60 * 24)
  return diffDays <= 2
}

function escapeCsvCell(value: string | null | undefined): string {
  const raw = value ?? ''
  // Neutralize CSV formula injection in spreadsheet tools.
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replace(/"/g, '""')}"`
}

export function formatEstimate(hours: number | null | undefined, emptyLabel = 'No estimate'): string {
  if (hours === null || hours === undefined || hours <= 0) return emptyLabel
  const totalMinutes = Math.round(hours * 60)
  const wholeHours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  if (wholeHours === 0) return `${mins}m`
  if (mins === 0) return `${wholeHours}h`
  return `${wholeHours}h ${mins}m`
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function exportTasksCsv(tasks: Task[], filename: string): void {
  const headers = [
    'ID',
    'Title',
    'Status',
    'Priority',
    'Assignee',
    'Due Date',
    'Estimated Hours',
    'Description',
  ]
  const rows = tasks.map((task) =>
    [
      String(task.id),
      task.title,
      TASK_STATUS_LABELS[task.status],
      TASK_PRIORITY_LABELS[task.priority],
      task.assignee?.full_name ?? 'Unassigned',
      task.due_date ?? '',
      task.estimated_hours !== null && task.estimated_hours !== undefined
        ? String(task.estimated_hours)
        : '',
      task.description ?? '',
    ]
      .map(escapeCsvCell)
      .join(','),
  )
  const csv = [headers.join(','), ...rows].join('\n')
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename)
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
