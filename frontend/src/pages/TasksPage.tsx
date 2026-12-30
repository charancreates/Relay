import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Inbox,
  Lock,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react'
import { PriorityBadge, TaskStatusBadge } from '../components/Badges'
import { ConfirmModal } from '../components/ConfirmModal'
import { TaskDetailDrawer } from '../components/TaskDetailDrawer'
import { TaskFormModal } from '../components/TaskFormModal'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useProjects } from '../hooks/useProjects'
import {
  useDeleteTask,
  useTasks,
  useUpdateTask,
  useUpdateTaskStatus,
} from '../hooks/useTasks'
import { useUsers } from '../hooks/useUsers'
import { useAuth } from '../lib/auth'
import {
  exportTasksCsv,
  formatDate,
  formatEstimate,
  getInitials,
  isTaskDueSoon,
  isTaskOverdue,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
} from '../lib/format'
import { useToast } from '../lib/toast'
import type { Task, TaskFilters, TaskPriority, TaskStatus } from '../types/api'

type SortOption =
  | 'created_desc'
  | 'created_asc'
  | 'priority_desc'
  | 'priority_asc'
  | 'due_asc'
  | 'due_desc'
  | 'estimate_desc'
  | 'estimate_asc'

const PAGE_SIZE = 50

const SORT_MAP: Record<SortOption, Pick<TaskFilters, 'sort_by' | 'sort_order'>> = {
  created_desc: { sort_by: 'created_at', sort_order: 'desc' },
  created_asc: { sort_by: 'created_at', sort_order: 'asc' },
  priority_desc: { sort_by: 'priority', sort_order: 'desc' },
  priority_asc: { sort_by: 'priority', sort_order: 'asc' },
  due_asc: { sort_by: 'due_date', sort_order: 'asc' },
  due_desc: { sort_by: 'due_date', sort_order: 'desc' },
  estimate_desc: { sort_by: 'estimated_hours', sort_order: 'desc' },
  estimate_asc: { sort_by: 'estimated_hours', sort_order: 'asc' },
}

export function TasksPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, isManagerOrAdmin } = useAuth()
  const { showToast } = useToast()

  const rawProject = searchParams.get('project') ?? ''
  const projectFilter =
    rawProject && Number.isFinite(Number(rawProject)) && Number(rawProject) > 0
      ? Number(rawProject)
      : undefined

  const statusFilter = TASK_STATUSES.includes(searchParams.get('status') as TaskStatus)
    ? (searchParams.get('status') as TaskStatus)
    : ''
  const priorityFilter = TASK_PRIORITIES.includes(searchParams.get('priority') as TaskPriority)
    ? (searchParams.get('priority') as TaskPriority)
    : ''

  const rawAssignee = searchParams.get('assignee') ?? ''
  const assigneeFilter: number | 'unassigned' | '' =
    rawAssignee === 'unassigned'
      ? 'unassigned'
      : rawAssignee && Number.isFinite(Number(rawAssignee)) && Number(rawAssignee) > 0
        ? Number(rawAssignee)
        : ''

  const sortParam = searchParams.get('sort') as SortOption | null
  const sortOption: SortOption = sortParam && sortParam in SORT_MAP ? sortParam : 'priority_desc'
  const page = Math.max(0, Number(searchParams.get('page') ?? '0') || 0)

  const [searchInput, setSearchInput] = useState(searchParams.get('q') ?? '')
  const debouncedSearch = useDebouncedValue(searchInput, 250)

  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null)

  const updateParam = useCallback(
    (updates: Record<string, string | null>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(updates)) {
            if (v === null || v === '') next.delete(k)
            else next.set(k, v)
          }
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  useEffect(() => {
    const trimmed = debouncedSearch.trim()
    const current = searchParams.get('q') ?? ''
    if (trimmed !== current) {
      updateParam({ q: trimmed || null, page: null })
    }
  }, [debouncedSearch, searchParams, updateParam])

  const filters = useMemo<TaskFilters>(
    () => ({
      project_id: projectFilter,
      status: statusFilter,
      priority: priorityFilter,
      assignee_id: assigneeFilter,
      search: debouncedSearch.trim() || undefined,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      ...SORT_MAP[sortOption],
    }),
    [projectFilter, statusFilter, priorityFilter, assigneeFilter, debouncedSearch, sortOption, page],
  )

  const { data: projectsData } = useProjects('', 200, 0, true)
  const projects = projectsData?.items ?? []
  const projectMap = useMemo(() => {
    const map = new Map<number, string>()
    for (const p of projects) map.set(p.id, p.name)
    return map
  }, [projects])

  const { data: usersData } = useUsers({ activeOnly: true })
  const users = usersData?.items ?? []

  const {
    data: tasksData,
    isLoading,
    isFetching,
    isPlaceholderData,
  } = useTasks(filters)
  const tasks = tasksData?.items ?? []
  const totalTasks = tasksData?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(totalTasks / PAGE_SIZE))

  const selectedTask = selectedTaskId ? tasks.find((t) => t.id === selectedTaskId) ?? null : null
  const activeProjectId = selectedTask?.project_id ?? editingTask?.project_id ?? deleteTarget?.project_id ?? 0

  const updateTask = useUpdateTask(activeProjectId)
  const deleteTask = useDeleteTask(activeProjectId)
  const updateTaskStatus = useUpdateTaskStatus(activeProjectId, (msg) => showToast(msg, 'error'))

  const hasActiveFilters = Boolean(
    searchInput.trim() || projectFilter || statusFilter || priorityFilter || assigneeFilter,
  )

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteTask.mutateAsync(deleteTarget.id)
      showToast(`Deleted "${deleteTarget.title}"`)
      if (selectedTaskId === deleteTarget.id) setSelectedTaskId(null)
      setDeleteTarget(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete task', 'error')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">All Tasks</h1>
          <p className="mt-1 text-sm text-stone-500">
            Search, filter, and track tasks across every project in{' '}
            {user?.organization.name ?? 'your workspace'}.
          </p>
        </div>
        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <span className="text-xs font-medium text-stone-500">
            {totalTasks} {totalTasks === 1 ? 'task' : 'tasks'}
          </span>
          {tasks.length > 0 && (
            <button
              type="button"
              onClick={() => exportTasksCsv(tasks, 'relay-all-tasks.csv')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 shadow-[0_1px_2px_rgba(28,25,23,0.04)] hover:bg-stone-50"
            >
              <Download className="h-3.5 w-3.5 text-stone-500" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      {/* Borderless filter row */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          <div className="relative min-w-[180px] flex-1 lg:max-w-[240px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search all tasks..."
              className="w-full rounded-lg border border-stone-200/90 bg-white py-1.5 pr-3 pl-8 text-[13px] text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by project"
            value={projectFilter ? String(projectFilter) : ''}
            onChange={(e) => updateParam({ project: e.target.value || null, page: null })}
            className="rounded-lg border border-stone-200/90 bg-white px-2.5 py-1.5 text-[13px] text-stone-700 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none"
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => updateParam({ status: e.target.value || null, page: null })}
            className="rounded-lg border border-stone-200/90 bg-white px-2.5 py-1.5 text-[13px] text-stone-700 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none"
          >
            <option value="">All statuses</option>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {TASK_STATUS_LABELS[s]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => updateParam({ priority: e.target.value || null, page: null })}
            className="rounded-lg border border-stone-200/90 bg-white px-2.5 py-1.5 text-[13px] text-stone-700 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none"
          >
            <option value="">All priorities</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {TASK_PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by assignee"
            value={assigneeFilter === '' ? '' : String(assigneeFilter)}
            onChange={(e) => updateParam({ assignee: e.target.value || null, page: null })}
            className="rounded-lg border border-stone-200/90 bg-white px-2.5 py-1.5 text-[13px] text-stone-700 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none"
          >
            <option value="">All assignees</option>
            <option value="unassigned">Unassigned</option>
            {users.map((u) => (
              <option key={u.id} value={String(u.id)}>
                {u.full_name}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort tasks"
            value={sortOption}
            onChange={(e) => updateParam({ sort: e.target.value, page: null })}
            className="ml-auto rounded-lg border border-stone-200/90 bg-white px-2.5 py-1.5 text-[13px] text-stone-700 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none"
          >
            <option value="priority_desc">Priority: High → Low</option>
            <option value="priority_asc">Priority: Low → High</option>
            <option value="due_asc">Due date: Soonest</option>
            <option value="due_desc">Due date: Latest</option>
            <option value="estimate_desc">Estimate: Longest</option>
            <option value="estimate_asc">Estimate: Shortest</option>
            <option value="created_desc">Newest first</option>
            <option value="created_asc">Oldest first</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('')
                updateParam({
                  q: null,
                  project: null,
                  status: null,
                  priority: null,
                  assignee: null,
                  page: null,
                })
              }}
              className="shrink-0 rounded-lg px-2 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
            >
              Clear
            </button>
          )}
        </div>

        <div className="h-0.5 w-full overflow-hidden rounded-full bg-transparent">
          {isFetching && isPlaceholderData && (
            <div className="h-full w-full animate-pulse rounded-full bg-orange-500/65" />
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="animate-pulse space-y-2 rounded-2xl border border-stone-200/80 bg-white p-6">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-12 rounded-xl bg-stone-100" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-16 text-center">
          <Inbox className="h-10 w-10 text-stone-300" />
          <h3 className="mt-3 text-base font-semibold text-stone-900">
            {hasActiveFilters ? 'No matching tasks' : 'No tasks yet'}
          </h3>
          <p className="mt-1 max-w-sm text-sm text-stone-500">
            {hasActiveFilters
              ? 'Try adjusting your search or filter selections.'
              : 'Open a project to create your first task.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-stone-200 text-left text-sm">
                <thead className="bg-stone-50/80 text-xs font-semibold tracking-wider text-stone-500 uppercase">
                  <tr>
                    <th className="px-5 py-3.5">Task</th>
                    <th className="px-4 py-3.5">Project</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Priority</th>
                    <th className="px-4 py-3.5">Assignee</th>
                    <th className="px-4 py-3.5">Est. Time</th>
                    <th className="px-4 py-3.5">Due Date</th>
                    {isManagerOrAdmin && <th className="px-4 py-3.5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {tasks.map((task) => {
                    const canChangeStatus =
                      !task.project_is_archived &&
                      (isManagerOrAdmin || task.assignee_id === user?.id)
                    const overdue = isTaskOverdue(task)
                    const dueSoon = isTaskDueSoon(task)
                    const projectName = projectMap.get(task.project_id) ?? `Project #${task.project_id}`

                    return (
                      <tr
                        key={task.id}
                        onClick={() => setSelectedTaskId(task.id)}
                        className="cursor-pointer transition-colors hover:bg-stone-50/90"
                      >
                        <td className="max-w-xs px-5 py-3.5">
                          <p className="font-medium text-stone-900">{task.title}</p>
                          {task.description && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-stone-500">
                              {task.description}
                            </p>
                          )}
                        </td>
                        <td
                          className="px-4 py-3.5 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Link
                            to={`/projects/${task.project_id}`}
                            className="rounded-md bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700 hover:bg-stone-200 hover:text-stone-900"
                          >
                            {projectName}
                          </Link>
                        </td>
                        <td
                          className="px-4 py-3.5 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canChangeStatus ? (
                            <select
                              aria-label={`Status for ${task.title}`}
                              value={task.status}
                              onChange={(e) =>
                                updateTaskStatus.mutate({
                                  taskId: task.id,
                                  status: e.target.value as TaskStatus,
                                })
                              }
                              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none"
                            >
                              {TASK_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {TASK_STATUS_LABELS[s]}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <TaskStatusBadge status={task.status} />
                              <Lock
                                className="h-3.5 w-3.5 text-stone-400"
                                aria-label="Only assigned user or manager can change status"
                              />
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <PriorityBadge priority={task.priority} />
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {task.assignee ? (
                            <div className="flex items-center gap-2">
                              <span className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-stone-200/85 text-[10px] font-semibold text-stone-700 ring-1 ring-stone-300/60">
                                {getInitials(task.assignee.full_name)}
                              </span>
                              <span className="text-stone-700">{task.assignee.full_name}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-stone-400 italic">Unassigned</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {task.estimated_hours !== null && task.estimated_hours !== undefined ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-stone-700">
                              <Clock className="h-3.5 w-3.5 text-stone-400" />
                              {formatEstimate(task.estimated_hours)}
                            </span>
                          ) : (
                            <span className="text-xs text-stone-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                              overdue ? 'text-rose-700' : dueSoon ? 'text-amber-700' : 'text-stone-600'
                            }`}
                          >
                            {overdue ? (
                              <AlertCircle className="h-3.5 w-3.5" />
                            ) : (
                              <Calendar className="h-3.5 w-3.5 opacity-70" />
                            )}
                            {formatDate(task.due_date)}
                          </span>
                        </td>
                        {isManagerOrAdmin && (
                          <td
                            className="px-4 py-3.5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div
                              className={`inline-flex items-center gap-1 ${task.project_is_archived ? 'hidden' : ''}`}
                            >
                              <button
                                type="button"
                                onClick={() => setEditingTask(task)}
                                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-800"
                                aria-label={`Edit ${task.title}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(task)}
                                className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                                aria-label={`Delete ${task.title}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-stone-200/80 pt-3">
              <p className="text-xs text-stone-500">
                Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, totalTasks)} of{' '}
                {totalTasks} tasks
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => updateParam({ page: String(page - 1) })}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page + 1 >= totalPages}
                  onClick={() => updateParam({ page: String(page + 1) })}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <TaskDetailDrawer
        task={selectedTask}
        canManageTasks={isManagerOrAdmin}
        currentUserId={user?.id ?? -1}
        onClose={() => setSelectedTaskId(null)}
        onStatusChange={(taskId, status) => updateTaskStatus.mutate({ taskId, status })}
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
        onConfirm={handleConfirmDelete}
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
