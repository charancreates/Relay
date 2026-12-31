import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListTodo,
  Users,
} from 'lucide-react'
import { PriorityBadge, ProjectStatusBadge, RoleBadge, TaskStatusBadge } from '../components/Badges'
import { NotificationsWidget } from '../components/NotificationsWidget'
import { useDashboard } from '../hooks/useDashboard'
import { useTasks } from '../hooks/useTasks'
import { useAuth } from '../lib/auth'
import { formatDate, formatEstimate, getInitials, isTaskOverdue } from '../lib/format'

function DashboardSkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="flex items-end justify-between">
        <div className="space-y-2">
          <div className="h-7 w-48 rounded-lg bg-stone-200" />
          <div className="h-4 w-72 rounded-lg bg-stone-100" />
        </div>
        <div className="h-9 w-32 rounded-xl bg-stone-200" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl border border-stone-200/80 bg-white p-5" />
        ))}
      </div>
      <div className="h-36 rounded-2xl border border-stone-200/80 bg-white p-6" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="h-72 rounded-2xl border border-stone-200/80 bg-white xl:col-span-2" />
        <div className="h-72 rounded-2xl border border-stone-200/80 bg-white" />
      </div>
    </div>
  )
}

export function DashboardPage() {
  const { user, isManagerOrAdmin } = useAuth()
  const { data: dashboard, isLoading, error } = useDashboard()
  const { data: myTasksData } = useTasks({
    assignee_id: user?.id,
    sort_by: 'due_date',
    sort_order: 'asc',
    limit: 50,
    offset: 0,
  })
  const myActiveTasks = (myTasksData?.items ?? []).filter((t) => t.status !== 'done')

  if (isLoading) return <DashboardSkeleton />

  if (error || !dashboard) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        Failed to load dashboard summary. Please check that the API server is running.
      </div>
    )
  }

  const todoCount = dashboard.tasks_by_status.todo ?? 0
  const inProgressCount = dashboard.tasks_by_status.in_progress ?? 0
  const reviewCount = dashboard.tasks_by_status.review ?? 0
  const doneCount = dashboard.tasks_by_status.done ?? 0
  const totalTasks = dashboard.total_tasks || 0

  const pct = (value: number) => (totalTasks > 0 ? Math.round((value / totalTasks) * 100) : 0)

  const cards = [
    {
      label: 'Total Projects',
      value: dashboard.total_projects,
      sub: 'Archived not included',
      icon: FolderKanban,
      iconBg: 'bg-orange-50 text-orange-700',
      to: '/projects',
    },
    {
      label: 'Total Tasks',
      value: dashboard.total_tasks,
      sub: `${dashboard.unassigned_tasks} unassigned`,
      icon: ListTodo,
      iconBg: 'bg-stone-100 text-stone-700',
      to: '/tasks',
    },
    {
      label: 'In Progress',
      value: inProgressCount,
      sub: `${pct(inProgressCount)}% of all tasks`,
      icon: Clock,
      iconBg: 'bg-amber-50 text-amber-600',
      to: '/tasks?status=in_progress',
    },
    {
      label: 'Completed',
      value: doneCount,
      sub: `${pct(doneCount)}% completion rate`,
      icon: CheckCircle2,
      iconBg: 'bg-emerald-50 text-emerald-600',
      to: '/tasks?status=done',
    },
  ]

  const maxEmployeeTasks = Math.max(
    1,
    ...dashboard.employee_distribution.map((row) => row.total_tasks),
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            {user?.organization.name ?? 'Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Welcome back{user ? `, ${user.full_name.split(' ')[0]}` : ''}. Overview of work across
            projects and team members.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {dashboard.overdue_tasks > 0 && (
            <Link
              to="/tasks?sort=due_asc"
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <AlertCircle className="h-3.5 w-3.5" />
              {dashboard.overdue_tasks} overdue
            </Link>
          )}
          <Link
            to="/projects"
            className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800"
          >
            View Projects
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Onboarding callout for brand-new workspaces */}
      {dashboard.total_projects === 0 && (
        <section className="flex flex-col gap-4 rounded-2xl border border-orange-200 bg-orange-50/75 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-stone-900">Your workspace is ready</h2>
            <p className="mt-1 text-sm text-stone-600">
              Start by adding your teammates and creating your first project.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/team"
              className="rounded-xl border border-orange-200 bg-white px-4 py-2 text-sm font-semibold text-orange-800 hover:bg-orange-50"
            >
              Add Team Members
            </Link>
            <Link
              to="/projects"
              className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800"
            >
              Create First Project
            </Link>
          </div>
        </section>
      )}

      {/* Summary KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, sub, icon: Icon, iconBg, to }) => (
          <Link
            key={label}
            to={to}
            className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs transition-all hover:border-orange-200 hover:shadow-sm"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">
                  {label}
                </p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-stone-900">{value}</p>
                <p className="mt-1 text-xs text-stone-500">{sub}</p>
              </div>
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconBg}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        {/* Each column stacks on its own, so a tall card leaves no gap beside it. */}
        <div className="space-y-6 xl:col-span-2">
          {/* Personal focus strip: Your active tasks */}
          <section className="rounded-2xl border border-stone-200/80 bg-white shadow-xs">
            <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-6 py-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4.5 w-4.5 text-orange-700" />
                <h2 className="text-base font-semibold text-stone-900">Your Active Tasks</h2>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-700">
                  {myActiveTasks.length}
                </span>
              </div>
              <Link to="/my-tasks" className="text-xs font-semibold text-orange-700 hover:underline">
                Open My Tasks →
              </Link>
            </div>
            {myActiveTasks.length === 0 ? (
              <p className="px-6 py-5 text-sm text-stone-500">
                You&apos;re all caught up — no open tasks are assigned to you right now.
              </p>
            ) : (
              <div className="divide-y divide-stone-100">
                {myActiveTasks.slice(0, 4).map((task) => {
                  const overdue = isTaskOverdue(task)
                  return (
                    <Link
                      key={task.id}
                      to={`/projects/${task.project_id}?task=${task.id}`}
                      className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 transition-colors hover:bg-stone-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-stone-900">{task.title}</p>
                        <p
                          className={`mt-0.5 inline-flex items-center gap-1 text-xs ${
                            overdue ? 'font-semibold text-rose-700' : 'text-stone-500'
                          }`}
                        >
                          {overdue ? (
                            <AlertCircle className="h-3.5 w-3.5" />
                          ) : (
                            <Calendar className="h-3.5 w-3.5 opacity-70" />
                          )}
                          {formatDate(task.due_date)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <TaskStatusBadge status={task.status} />
                        <PriorityBadge priority={task.priority} compact />
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
          </section>

          {/* Status breakdown bar */}
          <section className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-xs">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-base font-semibold text-stone-900">Task Status Breakdown</h2>
              <p className="text-xs text-stone-500">
                {totalTasks} total tasks
                {dashboard.total_estimated_hours > 0 && (
                  <span>
                    {' '}
                    • Est. remaining:{' '}
                    <strong className="font-semibold text-stone-700">
                      {formatEstimate(dashboard.remaining_estimated_hours, '0h')}
                    </strong>{' '}
                    of {formatEstimate(dashboard.total_estimated_hours, '0h')}
                  </span>
                )}
              </p>
            </div>

            <div className="mt-4 flex h-3.5 w-full overflow-hidden rounded-full bg-stone-100">
              {totalTasks > 0 && (
                <>
                  <div
                    style={{ width: `${(todoCount / totalTasks) * 100}%` }}
                    className="bg-stone-400 transition-all duration-300"
                    title={`To Do: ${todoCount}`}
                  />
                  <div
                    style={{ width: `${(inProgressCount / totalTasks) * 100}%` }}
                    className="bg-amber-400 transition-all duration-300"
                    title={`In Progress: ${inProgressCount}`}
                  />
                  <div
                    style={{ width: `${(reviewCount / totalTasks) * 100}%` }}
                    className="bg-violet-400 transition-all duration-300"
                    title={`Review: ${reviewCount}`}
                  />
                  <div
                    style={{ width: `${(doneCount / totalTasks) * 100}%` }}
                    className="bg-emerald-500 transition-all duration-300"
                    title={`Completed: ${doneCount}`}
                  />
                </>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                { label: 'To Do', count: todoCount, dot: 'bg-stone-400' },
                { label: 'In Progress', count: inProgressCount, dot: 'bg-amber-400' },
                { label: 'Review', count: reviewCount, dot: 'bg-violet-400' },
                { label: 'Completed', count: doneCount, dot: 'bg-emerald-500' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between rounded-xl border border-stone-100 bg-stone-50/70 px-4 py-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span className={`h-2.5 w-2.5 rounded-full ${item.dot}`} />
                    <span className="text-sm font-medium text-stone-700">{item.label}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-bold text-stone-900">{item.count}</span>
                    <span className="ml-1.5 text-xs text-stone-500">({pct(item.count)}%)</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Employee Task Distribution */}
          <section className="rounded-2xl border border-stone-200/80 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-stone-100 px-6 py-4">
              <div className="flex items-center gap-2">
                <Users className="h-4.5 w-4.5 text-orange-700" />
                <h2 className="text-base font-semibold text-stone-900">
                  Employee Task Distribution
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-stone-500">
                  {dashboard.employee_distribution.length} members
                </span>
                {isManagerOrAdmin && (
                  <Link
                    to="/workload"
                    className="text-xs font-semibold text-orange-700 hover:underline"
                  >
                    Venn &amp; Workload →
                  </Link>
                )}
              </div>
            </div>

            <div className="divide-y divide-stone-100">
              {dashboard.employee_distribution.map((member) => (
                <div key={member.user_id} className="px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold ${
                          member.is_active
                            ? 'bg-stone-200/90 text-stone-700 ring-1 ring-stone-300/60'
                            : 'bg-stone-100 text-stone-400'
                        }`}
                      >
                        {getInitials(member.full_name)}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p
                            className={`text-sm font-semibold ${
                              member.is_active ? 'text-stone-900' : 'text-stone-400 line-through'
                            }`}
                          >
                            {member.full_name}
                          </p>
                          <RoleBadge role={member.role} />
                          {!member.is_active && (
                            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-500">
                              Inactive
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500">{member.email}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-stone-600">
                      <span>To Do: {member.todo}</span>
                      <span>In Prog: {member.in_progress}</span>
                      <span>Review: {member.review}</span>
                      <span>Done: {member.done}</span>
                      <span className="rounded-full bg-stone-100 px-2.5 py-0.5 font-semibold text-stone-900">
                        {member.total_tasks} total
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-stone-100">
                    {member.total_tasks > 0 && (
                      <>
                        <div
                          style={{ width: `${(member.todo / maxEmployeeTasks) * 100}%` }}
                          className="bg-stone-400 transition-all duration-300"
                        />
                        <div
                          style={{ width: `${(member.in_progress / maxEmployeeTasks) * 100}%` }}
                          className="bg-amber-400 transition-all duration-300"
                        />
                        <div
                          style={{ width: `${(member.review / maxEmployeeTasks) * 100}%` }}
                          className="bg-violet-400 transition-all duration-300"
                        />
                        <div
                          style={{ width: `${(member.done / maxEmployeeTasks) * 100}%` }}
                          className="bg-emerald-500 transition-all duration-300"
                        />
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <NotificationsWidget />

          {/* Recent Projects (loaded inside /dashboard — single request) */}
          <section className="rounded-2xl border border-stone-200/80 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-stone-100 px-6 py-4">
              <h2 className="text-base font-semibold text-stone-900">Recent Projects</h2>
              <Link to="/projects" className="text-xs font-semibold text-orange-700 hover:underline">
                See all
              </Link>
            </div>
            <div className="divide-y divide-stone-100">
              {dashboard.recent_projects.map((project) => {
                const done = project.status_counts?.done ?? 0
                const progressPct =
                  project.task_count > 0 ? Math.round((done / project.task_count) * 100) : 0
                return (
                  <Link
                    key={project.id}
                    to={`/projects/${project.id}`}
                    className="block px-6 py-3.5 transition-colors hover:bg-stone-50"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="truncate text-sm font-medium text-stone-900">{project.name}</p>
                      <ProjectStatusBadge status={project.status} />
                    </div>
                    <div className="mt-2 flex items-center gap-2.5">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-100">
                        <div
                          style={{ width: `${progressPct}%` }}
                          className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                        />
                      </div>
                      <span className="text-[11px] font-medium text-stone-500">
                        {done}/{project.task_count} done
                      </span>
                    </div>
                  </Link>
                )
              })}
              {dashboard.recent_projects.length === 0 && (
                <p className="px-6 py-8 text-center text-sm text-stone-400">No projects yet.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
