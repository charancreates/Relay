import { useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  Activity,
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Inbox,
  Layers,
  UserCheck,
  Users,
} from 'lucide-react'
import { PriorityBadge, RoleBadge, TaskStatusBadge } from '../components/Badges'
import { ProjectVennDiagram } from '../components/ProjectVennDiagram'
import { useTeamWorkload } from '../hooks/useDashboard'
import { useUpdateTask } from '../hooks/useTasks'
import { useAuth } from '../lib/auth'
import { formatDate, formatEstimate, getInitials } from '../lib/format'
import { useToast } from '../lib/toast'
import type { LoadStatus, WorkloadTaskItem } from '../types/api'

const LOAD_STYLES: Record<LoadStatus, { label: string; badge: string; dot: string }> = {
  free: {
    label: 'Free',
    badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200/90',
    dot: 'bg-emerald-500',
  },
  moderate: {
    label: 'Moderate',
    badge: 'bg-amber-50 text-amber-800 ring-amber-300/70',
    dot: 'bg-amber-400',
  },
  busy: {
    label: 'Busy',
    badge: 'bg-orange-100/85 text-orange-900 ring-orange-300/80',
    dot: 'bg-orange-700',
  },
}

function LoadBadge({ status }: { status: LoadStatus }) {
  const s = LOAD_STYLES[status]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${s.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  )
}

function QuickAssignRow({
  task,
  members,
  onAssign,
  disabled,
}: {
  task: WorkloadTaskItem
  members: Array<{ user_id: number; full_name: string; load_status: LoadStatus; active_tasks: number }>
  onAssign: (task: WorkloadTaskItem, userId: number) => void
  disabled: boolean
}) {
  return (
    <div className="flex flex-col gap-2.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/projects/${task.project_id}?task=${task.id}`}
            className="text-sm font-semibold text-stone-900 hover:text-orange-700"
          >
            {task.title}
          </Link>
          <PriorityBadge priority={task.priority} compact />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-stone-500">
          <span className="rounded-md bg-stone-100 px-2 py-0.5 font-medium text-stone-700">
            {task.project_name}
          </span>
          {task.due_date && (
            <span
              className={`inline-flex items-center gap-1 ${
                task.is_overdue ? 'font-semibold text-rose-700' : ''
              }`}
            >
              <Calendar className="h-3 w-3 opacity-70" />
              {formatDate(task.due_date)}
            </span>
          )}
          {task.estimated_hours !== null && task.estimated_hours !== undefined && (
            <span>{formatEstimate(task.estimated_hours)}</span>
          )}
        </div>
      </div>

      <select
        aria-label={`Assign ${task.title}`}
        disabled={disabled}
        defaultValue=""
        onChange={(e) => {
          const val = Number(e.target.value)
          if (val > 0) onAssign(task, val)
        }}
        className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none sm:w-56"
      >
        <option value="" disabled>
          Assign to teammate...
        </option>
        {members.map((m) => (
          <option key={m.user_id} value={String(m.user_id)}>
            {m.full_name} — {LOAD_STYLES[m.load_status].label} ({m.active_tasks})
          </option>
        ))}
      </select>
    </div>
  )
}

export function WorkloadPage() {
  const { isManagerOrAdmin } = useAuth()
  const { showToast } = useToast()
  const [loadFilter, setLoadFilter] = useState<LoadStatus | 'all'>('all')
  const [assigningTaskId, setAssigningTaskId] = useState<number | null>(null)

  const { data: workload, isLoading, error } = useTeamWorkload(isManagerOrAdmin)
  const updateTask = useUpdateTask(0)

  if (!isManagerOrAdmin) {
    return <Navigate to="/my-tasks" replace />
  }

  const members = workload?.members ?? []
  const projects = workload?.projects ?? []
  const unassigned = workload?.unassigned_tasks ?? []

  const filteredMembers = useMemo(() => {
    if (loadFilter === 'all') return members
    return members.filter((m) => m.load_status === loadFilter)
  }, [members, loadFilter])

  // Prefer free teammates at top of quick-assign dropdown
  const sortedForAssign = useMemo(
    () => [...members].sort((a, b) => a.active_tasks - b.active_tasks || a.full_name.localeCompare(b.full_name)),
    [members],
  )

  const matrixProjects = useMemo(
    () => projects.filter((p) => p.active_task_count > 0).slice(0, 6),
    [projects],
  )

  const maxActiveTasks = Math.max(1, ...members.map((m) => m.active_tasks))

  const handleQuickAssign = async (task: WorkloadTaskItem, userId: number) => {
    const assignee = members.find((m) => m.user_id === userId)
    setAssigningTaskId(task.id)
    try {
      await updateTask.mutateAsync({
        taskId: task.id,
        payload: { assignee_id: userId },
      })
      showToast(`Assigned "${task.title}" to ${assignee?.full_name ?? 'teammate'}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to assign task', 'error')
    } finally {
      setAssigningTaskId(null)
    }
  }

  if (isLoading) {
    return (
      <div className="animate-pulse space-y-6">
        <div className="h-8 w-56 rounded-lg bg-stone-200" />
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-2xl border border-stone-200/80 bg-white" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="h-96 rounded-2xl border border-stone-200/80 bg-white" />
          <div className="h-96 rounded-2xl border border-stone-200/80 bg-white" />
        </div>
      </div>
    )
  }

  if (error || !workload) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        Could not load team workload data.
      </div>
    )
  }

  const freeCount = workload.availability_counts.free ?? 0
  const moderateCount = workload.availability_counts.moderate ?? 0
  const busyCount = workload.availability_counts.busy ?? 0

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Team Workload</h1>
          <p className="mt-1 text-sm text-stone-500">
            See who is working on what, which projects overlap, and who is free for new tasks.
          </p>
        </div>
        <Link
          to="/team"
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 shadow-xs hover:bg-stone-50 sm:self-auto"
        >
          <Users className="h-3.5 w-3.5 text-stone-500" />
          Manage Team
        </Link>
      </div>

      {/* Availability KPI cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[
          {
            label: 'Free / Available',
            value: freeCount,
            sub: '0 active tasks',
            icon: UserCheck,
            iconBg: 'bg-emerald-50 text-emerald-700',
            filter: 'free' as const,
          },
          {
            label: 'Moderate Load',
            value: moderateCount,
            sub: '1–2 active tasks',
            icon: Activity,
            iconBg: 'bg-amber-50 text-amber-700',
            filter: 'moderate' as const,
          },
          {
            label: 'Busy',
            value: busyCount,
            sub: '3+ active tasks',
            icon: Flame,
            iconBg: 'bg-orange-100/80 text-orange-800',
            filter: 'busy' as const,
          },
          {
            label: 'Unassigned Active',
            value: unassigned.length,
            sub: 'Ready to assign',
            icon: Inbox,
            iconBg: unassigned.length > 0 ? 'bg-rose-50 text-rose-700' : 'bg-stone-100 text-stone-500',
            filter: 'all' as const,
          },
        ].map(({ label, value, sub, icon: Icon, iconBg, filter }) => (
          <button
            key={label}
            type="button"
            onClick={() => setLoadFilter(filter)}
            className="rounded-2xl border border-stone-200/80 bg-white p-5 text-left shadow-xs transition-all hover:border-orange-200 hover:shadow-sm"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                  {label}
                </p>
                <p className="mt-1.5 text-3xl font-bold tracking-tight text-stone-900">{value}</p>
                <p className="mt-0.5 text-xs text-stone-500">{sub}</p>
              </div>
              <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconBg}`}>
                <Icon className="h-4.5 w-4.5" />
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Visuals Row: Venn Overlap + Active Load Comparison */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Layers className="h-4.5 w-4.5 text-orange-700" />
                <h2 className="text-base font-semibold text-stone-900">
                  Project Overlap (Venn View)
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-stone-500">
                Who is shared across projects vs. working on one project or free.
              </p>
            </div>
          </div>

          <ProjectVennDiagram projects={projects} members={members} />
        </section>

        <section className="flex flex-col rounded-2xl border border-stone-200/80 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-stone-900">Active Workload Balance</h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Open tasks per active team member (To Do + In Progress + Review).
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium text-stone-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-400" /> In Progress
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-violet-400" /> Review
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-stone-400" /> To Do
              </span>
            </div>
          </div>

          <div className="flex-1 space-y-4">
            {members.map((member) => {
              const inProgPct = (member.in_progress / maxActiveTasks) * 100
              const reviewPct = (member.review / maxActiveTasks) * 100
              const todoPct = (member.todo / maxActiveTasks) * 100
              return (
                <div key={member.user_id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-200/90 text-[10px] font-semibold text-stone-700">
                        {getInitials(member.full_name)}
                      </span>
                      <span className="truncate text-sm font-medium text-stone-900">
                        {member.full_name}
                      </span>
                      <LoadBadge status={member.load_status} />
                    </div>
                    <div className="shrink-0 text-right text-xs text-stone-600">
                      <strong className="font-semibold text-stone-900">
                        {member.active_tasks}
                      </strong>{' '}
                      active
                      {member.estimated_hours_remaining > 0 && (
                        <span className="ml-1.5 text-stone-400">
                          · {formatEstimate(member.estimated_hours_remaining, '0h')}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-stone-100">
                    {member.active_tasks > 0 && (
                      <>
                        <div
                          style={{ width: `${inProgPct}%` }}
                          className="bg-amber-400 transition-all duration-300"
                          title={`In Progress: ${member.in_progress}`}
                        />
                        <div
                          style={{ width: `${reviewPct}%` }}
                          className="bg-violet-400 transition-all duration-300"
                          title={`Review: ${member.review}`}
                        />
                        <div
                          style={{ width: `${todoPct}%` }}
                          className="bg-stone-400 transition-all duration-300"
                          title={`To Do: ${member.todo}`}
                        />
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      {/* Member × Project Matrix */}
      {matrixProjects.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xs">
          <div className="border-b border-stone-100 px-6 py-4">
            <h2 className="text-base font-semibold text-stone-900">Member × Project Matrix</h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Active task count per person inside each project.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-100 text-left text-xs">
              <thead className="bg-stone-50/80 font-semibold text-stone-500">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-3 py-3 text-center">Status</th>
                  {matrixProjects.map((project) => (
                    <th key={project.id} className="max-w-[140px] px-3 py-3 text-center">
                      <Link
                        to={`/projects/${project.id}`}
                        className="line-clamp-1 hover:text-orange-700 hover:underline"
                      >
                        {project.name}
                      </Link>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right">Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {members.map((member) => {
                  const countsByProject = new Map<number, number>()
                  for (const task of member.active_task_items) {
                    countsByProject.set(
                      task.project_id,
                      (countsByProject.get(task.project_id) ?? 0) + 1,
                    )
                  }
                  return (
                    <tr key={member.user_id} className="hover:bg-stone-50/60">
                      <td className="px-5 py-3 font-medium text-stone-900 whitespace-nowrap">
                        {member.full_name}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <LoadBadge status={member.load_status} />
                      </td>
                      {matrixProjects.map((project) => {
                        const count = countsByProject.get(project.id) ?? 0
                        const intensity =
                          count === 0
                            ? 'bg-stone-50 text-stone-300'
                            : count === 1
                              ? 'bg-amber-50 text-amber-800 font-semibold'
                              : count === 2
                                ? 'bg-orange-100 text-orange-900 font-semibold'
                                : 'bg-orange-600 text-white font-bold'
                        return (
                          <td key={project.id} className="px-3 py-2.5 text-center">
                            <span
                              className={`inline-flex h-7 w-9 items-center justify-center rounded-lg ${intensity}`}
                            >
                              {count === 0 ? '—' : count}
                            </span>
                          </td>
                        )
                      })}
                      <td className="px-4 py-3 text-right font-semibold text-stone-900">
                        {member.active_tasks}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Who's Working On What Cards */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-stone-900">Who&apos;s Working On What</h2>
            <p className="text-xs text-stone-500">
              Exact active tasks per teammate so you can rebalance work quickly.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: `All (${members.length})` },
                { key: 'free', label: `Free (${freeCount})` },
                { key: 'moderate', label: `Moderate (${moderateCount})` },
                { key: 'busy', label: `Busy (${busyCount})` },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setLoadFilter(item.key)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  loadFilter === item.key
                    ? 'bg-stone-900 text-white'
                    : 'bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredMembers.map((member) => (
            <article
              key={member.user_id}
              className="flex flex-col rounded-2xl border border-stone-200/80 bg-white shadow-xs"
            >
              <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-200/90 text-xs font-semibold text-stone-700 ring-1 ring-stone-300/60">
                    {getInitials(member.full_name)}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-stone-900">{member.full_name}</h3>
                      <RoleBadge role={member.role} />
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {member.active_tasks} active · {member.done} completed
                      {member.estimated_hours_remaining > 0
                        ? ` · ${formatEstimate(member.estimated_hours_remaining, '0h')} left`
                        : ''}
                    </p>
                  </div>
                </div>
                <LoadBadge status={member.load_status} />
              </div>

              <div className="flex-1 p-4">
                {member.active_task_items.length === 0 ? (
                  <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-emerald-200 bg-emerald-50/50 px-4 py-5 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Available — no open tasks assigned right now.
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {member.active_task_items.map((task) => (
                      <li
                        key={task.id}
                        className="rounded-xl border border-stone-100 bg-stone-50/70 px-3.5 py-2.5 transition-colors hover:border-stone-200"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link
                            to={`/projects/${task.project_id}?task=${task.id}`}
                            className="text-xs font-semibold text-stone-900 hover:text-orange-700"
                          >
                            {task.title}
                          </Link>
                          <div className="flex items-center gap-1.5">
                            <TaskStatusBadge status={task.status} />
                            <PriorityBadge priority={task.priority} compact />
                          </div>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[11px] text-stone-500">
                          <span className="rounded bg-white px-1.5 py-0.5 font-medium text-stone-600 ring-1 ring-stone-200/70">
                            {task.project_name}
                          </span>
                          {task.due_date && (
                            <span
                              className={`inline-flex items-center gap-1 ${
                                task.is_overdue ? 'font-semibold text-rose-700' : ''
                              }`}
                            >
                              {task.is_overdue ? (
                                <AlertCircle className="h-3 w-3" />
                              ) : (
                                <Calendar className="h-3 w-3 opacity-70" />
                              )}
                              {formatDate(task.due_date)}
                            </span>
                          )}
                          {task.estimated_hours !== null && task.estimated_hours !== undefined && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3 opacity-70" />
                              {formatEstimate(task.estimated_hours)}
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Unassigned Active Tasks Quick Assign */}
      {unassigned.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-stone-900">
                Unassigned Active Tasks ({unassigned.length})
              </h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Assign directly to a free teammate — lowest load appears first.
              </p>
            </div>
          </div>
          <div className="divide-y divide-stone-100">
            {unassigned.map((task) => (
              <QuickAssignRow
                key={task.id}
                task={task}
                members={sortedForAssign}
                disabled={assigningTaskId === task.id}
                onAssign={handleQuickAssign}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
