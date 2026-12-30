import type {
  IssueSeverity,
  IssueStatus,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
  UserRole,
} from '../types/api'
import {
  ISSUE_SEVERITY_LABELS,
  ISSUE_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  USER_ROLE_LABELS,
} from '../lib/format'

const TASK_STATUS_STYLES: Record<TaskStatus, string> = {
  todo: 'bg-stone-100 text-stone-700 ring-stone-200/90',
  in_progress: 'bg-amber-50 text-amber-800 ring-amber-300/70',
  review: 'bg-violet-50 text-violet-800 ring-violet-200/90',
  done: 'bg-emerald-50 text-emerald-800 ring-emerald-200/90',
}

const TASK_PRIORITY_STYLES: Record<TaskPriority, string> = {
  low: 'bg-stone-100 text-stone-600 ring-stone-200',
  medium: 'bg-teal-50 text-teal-800 ring-teal-200/90',
  high: 'bg-orange-100/80 text-orange-900 ring-orange-300/80',
  urgent: 'bg-rose-600 text-white ring-rose-600',
}

const ISSUE_SEVERITY_STYLES: Record<IssueSeverity, string> = {
  critical: 'bg-rose-600 text-white ring-rose-600',
  high: 'bg-orange-100/80 text-orange-900 ring-orange-300/80',
  medium: 'bg-teal-50 text-teal-800 ring-teal-200/90',
  low: 'bg-stone-100 text-stone-600 ring-stone-200',
}

const ISSUE_STATUS_STYLES: Record<IssueStatus, string> = {
  open: 'bg-rose-50 text-rose-800 ring-rose-200/90',
  in_progress: 'bg-amber-50 text-amber-800 ring-amber-300/70',
  resolved: 'bg-emerald-50 text-emerald-800 ring-emerald-200/90',
  closed: 'bg-stone-100 text-stone-700 ring-stone-200/90',
}

const PROJECT_STATUS_STYLES: Record<ProjectStatus, string> = {
  active: 'bg-teal-50 text-teal-800 ring-teal-200/90',
  completed: 'bg-emerald-50 text-emerald-800 ring-emerald-200/90',
  archived: 'bg-stone-100 text-stone-600 ring-stone-200/90',
}

const ROLE_STYLES: Record<UserRole, string> = {
  admin: 'bg-stone-900 text-stone-50 ring-stone-900',
  manager: 'bg-teal-50 text-teal-800 ring-teal-200/90',
  employee: 'bg-stone-100 text-stone-700 ring-stone-200/90',
}

const baseBadge =
  'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset'

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return <span className={`${baseBadge} ${TASK_STATUS_STYLES[status]}`}>{TASK_STATUS_LABELS[status]}</span>
}

export function PriorityBadge({
  priority,
  compact = false,
}: {
  priority: TaskPriority
  compact?: boolean
}) {
  return (
    <span
      className={`inline-flex items-center rounded-md font-medium ring-1 ring-inset ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${TASK_PRIORITY_STYLES[priority]}`}
    >
      {TASK_PRIORITY_LABELS[priority]}
    </span>
  )
}

export function SeverityBadge({ severity }: { severity: IssueSeverity }) {
  return (
    <span className={`${baseBadge} ${ISSUE_SEVERITY_STYLES[severity]}`}>
      {ISSUE_SEVERITY_LABELS[severity]}
    </span>
  )
}

export function IssueStatusBadge({ status }: { status: IssueStatus }) {
  return (
    <span className={`${baseBadge} ${ISSUE_STATUS_STYLES[status]}`}>
      {ISSUE_STATUS_LABELS[status]}
    </span>
  )
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <span className={`${baseBadge} ${PROJECT_STATUS_STYLES[status]}`}>
      {PROJECT_STATUS_LABELS[status]}
    </span>
  )
}

export function RoleBadge({ role }: { role: UserRole }) {
  return <span className={`${baseBadge} ${ROLE_STYLES[role]}`}>{USER_ROLE_LABELS[role]}</span>
}
