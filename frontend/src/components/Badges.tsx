import type { ProjectStatus, TaskPriority, TaskStatus, UserRole } from '../types/api'
import {
  PROJECT_STATUS_LABELS,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  USER_ROLE_LABELS,
} from '../lib/format'

const TASK_STATUS_STYLES: Record<TaskStatus, string> = {
  todo: 'bg-stone-100 text-stone-700 ring-stone-200/90',
  in_progress: 'bg-amber-50 text-amber-800 ring-amber-200/90',
  done: 'bg-emerald-50 text-emerald-800 ring-emerald-200/90',
}

const TASK_PRIORITY_STYLES: Record<TaskPriority, string> = {
  low: 'bg-stone-100 text-stone-600 ring-stone-200/90',
  medium: 'bg-yellow-50 text-yellow-800 ring-yellow-200/90',
  high: 'bg-orange-50 text-orange-800 ring-orange-200/90',
  urgent: 'bg-rose-50 text-rose-800 ring-rose-200/90',
}

const PROJECT_STATUS_STYLES: Record<ProjectStatus, string> = {
  active: 'bg-orange-50 text-orange-800 ring-orange-200/90',
  completed: 'bg-emerald-50 text-emerald-800 ring-emerald-200/90',
  archived: 'bg-stone-100 text-stone-600 ring-stone-200/90',
}

const ROLE_STYLES: Record<UserRole, string> = {
  admin: 'bg-stone-900 text-stone-50 ring-stone-900',
  manager: 'bg-orange-50 text-orange-800 ring-orange-200/90',
  employee: 'bg-stone-100 text-stone-700 ring-stone-200/90',
}

const baseBadge =
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ring-1 ring-inset'

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return <span className={`${baseBadge} ${TASK_STATUS_STYLES[status]}`}>{TASK_STATUS_LABELS[status]}</span>
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return (
    <span className={`${baseBadge} ${TASK_PRIORITY_STYLES[priority]}`}>
      {TASK_PRIORITY_LABELS[priority]}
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
