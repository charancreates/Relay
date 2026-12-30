import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  Inbox,
  Search,
} from 'lucide-react'
import { PriorityBadge } from '../components/Badges'
import { ConfirmModal } from '../components/ConfirmModal'
import { TaskDetailDrawer } from '../components/TaskDetailDrawer'
import { TaskFormModal } from '../components/TaskFormModal'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useProjects } from '../hooks/useProjects'
import { useDeleteTask, useTasks, useUpdateTask, useUpdateTaskStatus } from '../hooks/useTasks'
import { useUsers } from '../hooks/useUsers'
import { useAuth } from '../lib/auth'
import {
  formatDate,
  formatEstimate,
  isTaskDueSoon,
  isTaskOverdue,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
} from '../lib/format'
import { useToast } from '../lib/toast'
import type { Task, TaskFilters, TaskStatus } from '../types/api'

type TabFilter = 'active' | TaskStatus | 'all'
type SortOption = 'due_asc' | 'priority_desc' | 'created_desc'

const SORT_MAP: Record<SortOption, Pick<TaskFilters, 'sort_by' | 'sort_order'>> = {
  due_asc: { sort_by: 'due_date', sort_order: 'asc' },
  priority_desc: { sort_by: 'priority', sort_order: 'desc' },
  created_desc: { sort_by: 'created_at', sort_order: 'desc' },
}

export function MyTasksPage() {
  const { user, isManagerOrAdmin } = useAuth()
  const { showToast } = useToast()

  const [tab, setTab] = useState<TabFilter>('active')
  const [searchInput, setSearchInput] = useState('')
  const debouncedSearch = useDebouncedValue(searchInput, 200)
  const [sortOption, setSortOption] = useState<SortOption>('due_asc')
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null)

  const { data: usersData } = useUsers({ activeOnly: true })
  const users = usersData?.items ?? []

  const { data: projectsData } = useProjects('', 200, 0, true)
  const projectMap = useMemo(() => {
    const map = new Map<number, string>()
    for (const p of projectsData?.items ?? []) map.set(p.id, p.name)
    return map
  }, [projectsData])

  const filters = useMemo<TaskFilters>(
    () => ({
      assignee_id: user?.id,
      search: debouncedSearch.trim() || undefined,
      limit: 200,
      offset: 0,
      ...SORT_MAP[sortOption],
    }),
    [user?.id, debouncedSearch, sortOption],
  )

  const { data, isLoading } = useTasks(filters)
  const allMyTasks = data?.items ?? []

  const counts = useMemo(() => {
    let todo = 0
    let inProgress = 0
    let review = 0
    let done = 0
    let overdue = 0
    let remainingHours = 0
    for (const t of allMyTasks) {
      if (t.status === 'todo') todo += 1
      else if (t.status === 'in_progress') inProgress += 1
      else if (t.status === 'review') review += 1
      else done += 1
      if (isTaskOverdue(t)) overdue += 1
      if (t.status !== 'done' && t.estimated_hours) remainingHours += t.estimated_hours
    }
    return {
      todo,
      inProgress,
      review,
      done,
      overdue,
      active: todo + inProgress + review,
      remainingHours,
    }
  }, [allMyTasks])

  const visibleTasks = useMemo(() => {
    if (tab === 'all') return allMyTasks
    if (tab === 'active') return allMyTasks.filter((t) => t.status !== 'done')
    return allMyTasks.filter((t) => t.status === tab)
  }, [allMyTasks, tab])

  const selectedTask = selectedTaskId ? allMyTasks.find((t) => t.id === selectedTaskId) ?? null : null
  const activeProjectId =
    selectedTask?.project_id ?? editingTask?.project_id ?? deleteTarget?.project_id ?? 0
  const updateStatus = useUpdateTaskStatus(activeProjectId, (msg) =>
    showToast(msg, 'error'),
  )
  const updateTask = useUpdateTask(activeProjectId)
  const deleteTask = useDeleteTask(activeProjectId)

  const handleStatusChange = (task: Task, status: TaskStatus) => {
    if (task.status === status) return
    updateStatus.mutate({ taskId: task.id, status })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">My Tasks</h1>
          <p className="mt-1 text-sm text-stone-500">
            Everything assigned to you across all projects — update status as you make progress.
          </p>
        </div>
        {counts.remainingHours > 0 && (
          <div className="inline-flex items-center gap-1.5 self-start rounded-xl border border-stone-200/80 bg-white px-3.5 py-2 text-xs font-medium text-stone-600 shadow-xs sm:self-auto">
            <Clock className="h-3.5 w-3.5 text-orange-700" />
            Est. remaining:{' '}
            <strong className="font-semibold text-stone-900">
              {formatEstimate(counts.remainingHours, '0h')}
            </strong>
          </div>
        )}
      </div>

      {/* Personal summary cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          {
            label: 'To Do',
            value: counts.todo,
            icon: Circle,
            iconBg: 'bg-stone-100 text-stone-600',
            targetTab: 'todo' as TabFilter,
          },
          {
            label: 'In Progress',
            value: counts.inProgress,
            icon: Clock,
            iconBg: 'bg-amber-50 text-amber-700',
            targetTab: 'in_progress' as TabFilter,
          },
          {
            label: 'Review',
            value: counts.review,
            icon: Eye,
            iconBg: 'bg-violet-50 text-violet-700',
            targetTab: 'review' as TabFilter,
          },
          {
            label: 'Completed',
            value: counts.done,
            icon: CheckCircle2,
            iconBg: 'bg-emerald-50 text-emerald-700',
            targetTab: 'done' as TabFilter,
          },
          {
            label: 'Overdue',
            value: counts.overdue,
            icon: AlertCircle,
            iconBg: counts.overdue > 0 ? 'bg-rose-50 text-rose-700' : 'bg-stone-100 text-stone-400',
            targetTab: 'active' as TabFilter,
          },
        ].map(({ label, value, icon: Icon, iconBg, targetTab }) => (
          <button
            key={label}
            type="button"
            onClick={() => setTab(targetTab)}
            className="flex items-center justify-between rounded-2xl border border-stone-200/80 bg-white p-4 text-left shadow-xs transition-all hover:border-orange-200 hover:shadow-sm"
          >
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                {label}
              </p>
              <p className="mt-1 text-2xl font-bold tracking-tight text-stone-900">{value}</p>
            </div>
            <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconBg}`}>
              <Icon className="h-4.5 w-4.5" />
            </div>
          </button>
        ))}
      </div>

      {/* Tabs + search + sort */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'active', label: `Active (${counts.active})` },
              { key: 'todo', label: `To Do (${counts.todo})` },
              { key: 'in_progress', label: `In Progress (${counts.inProgress})` },
              { key: 'review', label: `Review (${counts.review})` },
              { key: 'done', label: `Completed (${counts.done})` },
              { key: 'all', label: `All (${allMyTasks.length})` },
            ] as Array<{ key: TabFilter; label: string }>
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === item.key
                  ? 'bg-stone-900 text-white'
                  : 'bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative min-w-[170px] flex-1 sm:w-52">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search my tasks..."
              className="w-full rounded-lg border border-stone-200/90 bg-white py-1.5 pr-3 pl-8 text-[13px] text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none"
            />
          </div>
          <select
            aria-label="Sort my tasks"
            value={sortOption}
            onChange={(e) => setSortOption(e.target.value as SortOption)}
            className="rounded-lg border border-stone-200/90 bg-white px-2.5 py-1.5 text-[13px] text-stone-700 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none"
          >
            <option value="due_asc">Due soonest</option>
            <option value="priority_desc">Highest priority</option>
            <option value="created_desc">Newest</option>
          </select>
        </div>
      </div>

      {/* Task list */}
      {isLoading ? (
        <div className="animate-pulse space-y-2.5 rounded-2xl border border-stone-200/80 bg-white p-5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-14 rounded-xl bg-stone-100" />
          ))}
        </div>
      ) : visibleTasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-16 text-center">
          <Inbox className="h-10 w-10 text-stone-300" />
          <h3 className="mt-3 text-base font-semibold text-stone-900">
            {tab === 'active' && allMyTasks.length > 0
              ? "You're all caught up!"
              : 'No tasks here'}
          </h3>
          <p className="mt-1 max-w-sm text-sm text-stone-500">
            {tab === 'active' && allMyTasks.length > 0
              ? 'All of your assigned tasks are completed. Nice work.'
              : 'Tasks assigned to you across any project will show up right here.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xs">
          {visibleTasks.map((task) => {
            const overdue = isTaskOverdue(task)
            const dueSoon = isTaskDueSoon(task)
            const projectName = projectMap.get(task.project_id) ?? `Project #${task.project_id}`

            return (
              <div
                key={task.id}
                onClick={() => setSelectedTaskId(task.id)}
                className="flex cursor-pointer flex-col gap-3 px-5 py-4 transition-colors hover:bg-stone-50/90 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`text-sm font-semibold ${
                        task.status === 'done'
                          ? 'text-stone-400 line-through'
                          : 'text-stone-900'
                      }`}
                    >
                      {task.title}
                    </p>
                    <PriorityBadge priority={task.priority} compact />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-xs text-stone-500">
                    <Link
                      to={`/projects/${task.project_id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-md bg-stone-100 px-2 py-0.5 font-medium text-stone-700 hover:bg-stone-200 hover:text-stone-900"
                    >
                      {projectName}
                    </Link>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        overdue ? 'text-rose-700' : dueSoon ? 'text-amber-700' : 'text-stone-500'
                      }`}
                    >
                      {overdue ? (
                        <AlertCircle className="h-3.5 w-3.5" />
                      ) : (
                        <Calendar className="h-3.5 w-3.5 opacity-70" />
                      )}
                      {formatDate(task.due_date)}
                    </span>
                    {task.estimated_hours !== null && task.estimated_hours !== undefined && (
                      <span className="inline-flex items-center gap-1 text-stone-500">
                        <Clock className="h-3 w-3 opacity-70" />
                        {formatEstimate(task.estimated_hours)}
                      </span>
                    )}
                  </div>
                </div>

                <div
                  className="flex shrink-0 items-center gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <select
                    aria-label={`Status for ${task.title}`}
                    value={task.status}
                    disabled={task.project_is_archived}
                    title={task.project_is_archived ? 'Project is archived' : undefined}
                    onChange={(e) => handleStatusChange(task, e.target.value as TaskStatus)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none disabled:opacity-60 ${
                      task.status === 'done'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : task.status === 'in_progress'
                          ? 'border-amber-300/80 bg-amber-50 text-amber-800'
                          : task.status === 'review'
                            ? 'border-violet-200 bg-violet-50 text-violet-800'
                          : 'border-stone-200 bg-white text-stone-700'
                    }`}
                  >
                    {TASK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {TASK_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <TaskDetailDrawer
        task={selectedTask}
        canManageTasks={isManagerOrAdmin}
        currentUserId={user?.id ?? -1}
        onClose={() => setSelectedTaskId(null)}
        onStatusChange={(taskId, status) => {
          const target = allMyTasks.find((t) => t.id === taskId)
          if (target) handleStatusChange(target, status)
        }}
        onEdit={(task) => setEditingTask(task)}
        onDelete={(task) => setDeleteTarget(task)}
      />

      <TaskFormModal
        open={Boolean(editingTask)}
        onClose={() => setEditingTask(null)}
        users={users}
        initialTask={editingTask}
        isSubmitting={updateTask.isPending}
        onSubmit={async (payload) => {
          if (!editingTask) return
          await updateTask.mutateAsync({ taskId: editingTask.id, payload })
          showToast('Task updated')
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Task"
        confirmLabel="Delete Task"
        isPending={deleteTask.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return
          try {
            await deleteTask.mutateAsync(deleteTarget.id)
            showToast(`Deleted "${deleteTarget.title}"`)
            if (selectedTaskId === deleteTarget.id) setSelectedTaskId(null)
            setDeleteTarget(null)
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to delete task', 'error')
          }
        }}
        message={
          <>
            Are you sure you want to delete{' '}
            <span className="font-semibold text-stone-900">{deleteTarget?.title}</span>?
          </>
        }
      />
    </div>
  )
}
