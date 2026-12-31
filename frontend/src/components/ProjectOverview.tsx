import { ArrowRight, Columns3 } from 'lucide-react'
import { useProjectMembers } from '../hooks/useProjectMembers'
import { formatDate, formatEstimate, getInitials, TASK_STATUS_LABELS, TASK_STATUSES } from '../lib/format'
import type { Project, TaskStatus } from '../types/api'
import { AttachmentList } from './AttachmentList'
import { RoleBadge } from './Badges'

const STATUS_COLORS: Record<TaskStatus, string> = {
  todo: 'bg-stone-400',
  in_progress: 'bg-amber-400',
  review: 'bg-violet-400',
  done: 'bg-emerald-500',
}
const MEMBERS_SHOWN = 6
const cardClass = 'rounded-2xl border border-stone-200/80 bg-white p-6 shadow-xs'

interface ProjectOverviewProps {
  project: Project
  canManageMembers: boolean
  isReadOnly: boolean
  onOpenMembers: () => void
  onOpenBoard: () => void
}

/** What the project is, who works on it and how far it is, shown before its tasks. */
export function ProjectOverview({
  project,
  canManageMembers,
  isReadOnly,
  onOpenMembers,
  onOpenBoard,
}: ProjectOverviewProps) {
  const { data: members, isLoading, isError } = useProjectMembers(project.id)
  const total = project.task_count
  const donePercent = total > 0 ? Math.round((project.status_counts.done / total) * 100) : 0

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <section className={cardClass}>
          <h2 className="text-base font-semibold text-stone-900">About</h2>
          <p className="mt-2 text-sm break-words whitespace-pre-line text-stone-600">
            {project.description || 'No description provided.'}
          </p>
          <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-stone-100 pt-4 sm:grid-cols-3">
            {[
              { label: 'Owner', value: project.owner?.full_name ?? 'Unassigned' },
              { label: 'Created', value: formatDate(project.created_at) },
              { label: 'Last updated', value: formatDate(project.updated_at) },
            ].map(({ label, value }) => (
              <div key={label}>
                <dt className="text-xs font-medium text-stone-500">{label}</dt>
                <dd className="mt-0.5 text-sm font-medium text-stone-900">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={cardClass}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-base font-semibold text-stone-900">Progress</h2>
            <p className="text-sm font-semibold text-stone-700">
              {total === 0 ? 'No tasks yet' : `${donePercent}% of ${total} tasks completed`}
            </p>
          </div>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
            {total > 0 &&
              TASK_STATUSES.map((status) => (
                <div
                  key={status}
                  style={{ width: `${(project.status_counts[status] / total) * 100}%` }}
                  className={STATUS_COLORS[status]}
                />
              ))}
          </div>
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-stone-600">
            {TASK_STATUSES.map((status) => (
              <li key={status} className="inline-flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${STATUS_COLORS[status]}`} />
                {TASK_STATUS_LABELS[status]}
                <span className="font-semibold text-stone-900">
                  {project.status_counts[status]}
                </span>
              </li>
            ))}
          </ul>
          {project.total_estimated_hours > 0 && (
            <p className="mt-3 text-sm text-stone-500">
              {formatEstimate(project.remaining_estimated_hours, '0h')} left of{' '}
              {formatEstimate(project.total_estimated_hours, '0h')} estimated
            </p>
          )}
          <button
            type="button"
            onClick={onOpenBoard}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800"
          >
            <Columns3 className="h-4 w-4" />
            Open Kanban board
            <ArrowRight className="h-4 w-4" />
          </button>
        </section>
      </div>

      <div className="space-y-6">
        <section className={cardClass}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-stone-900">
              Members{members ? ` (${members.length})` : ''}
            </h2>
            {canManageMembers && (
              <button
                type="button"
                onClick={onOpenMembers}
                className="text-xs font-semibold text-orange-700 hover:underline"
              >
                Manage
              </button>
            )}
          </div>
          {isLoading && <p className="mt-3 text-sm text-stone-500">Loading members...</p>}
          {isError && <p className="mt-3 text-sm text-rose-700">Could not load members.</p>}
          {members?.length === 0 && <p className="mt-3 text-sm text-stone-500">No members yet.</p>}
          <ul className="mt-2 divide-y divide-stone-100">
            {members?.slice(0, MEMBERS_SHOWN).map(({ user, is_owner }) => (
              <li key={user.id} className="flex items-center gap-3 py-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-200 text-xs font-semibold text-stone-700"
                >
                  {getInitials(user.full_name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-stone-900">
                    {user.full_name}
                    {!user.is_active && <span className="text-stone-500"> (inactive)</span>}
                  </p>
                  {is_owner && <p className="text-xs text-stone-500">Owner</p>}
                </div>
                <RoleBadge role={user.role} />
              </li>
            ))}
          </ul>
          {members && members.length > MEMBERS_SHOWN && (
            <button
              type="button"
              onClick={onOpenMembers}
              className="mt-2 text-xs font-semibold text-stone-600 hover:text-stone-900"
            >
              Show all {members.length}
            </button>
          )}
        </section>

        <div className={cardClass}>
          <AttachmentList projectId={project.id} isReadOnly={isReadOnly} />
        </div>
      </div>
    </div>
  )
}
