import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Columns3,
  Inbox,
  Loader2,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
} from 'lucide-react'
import { ProjectStatusBadge } from '../components/Badges'
import { KanbanBoard } from '../components/KanbanBoard'
import { Modal } from '../components/Modal'
import { ProjectFormModal } from '../components/ProjectFormModal'
import { TaskFormModal } from '../components/TaskFormModal'
import { TaskTable } from '../components/TaskTable'
import { useDeleteProject, useProjectDetail, useUpdateProject } from '../hooks/useProjects'
import {
  useCreateTask,
  useDeleteTask,
  useTasks,
  useUpdateTask,
  useUpdateTaskStatus,
} from '../hooks/useTasks'
import { useUsers } from '../hooks/useUsers'
import { useAuth } from '../lib/auth'
import { TASK_STATUS_LABELS, TASK_STATUSES } from '../lib/format'
import { useToast } from '../lib/toast'
import type { Task, TaskFilters, TaskStatus } from '../types/api'

type ViewMode = 'table' | 'kanban'
type SortOption = 'created_desc' | 'created_asc' | 'priority_desc' | 'priority_asc'

const SORT_MAP: Record<SortOption, Pick<TaskFilters, 'sort_by' | 'sort_order'>> = {
  created_desc: { sort_by: 'created_at', sort_order: 'desc' },
  created_asc: { sort_by: 'created_at', sort_order: 'asc' },
  priority_desc: { sort_by: 'priority', sort_order: 'desc' },
  priority_asc: { sort_by: 'priority', sort_order: 'asc' },
}

export function ProjectDetailPage() {
  const { projectId: projectIdParam } = useParams<{ projectId: string }>()
  const projectId = Number(projectIdParam)
  const navigate = useNavigate()
  const { user, isAdmin, isManagerOrAdmin } = useAuth()
  const { showToast } = useToast()

  const [viewMode, setViewMode] = useState<ViewMode>('kanban')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<TaskStatus | ''>('')
  const [assigneeFilter, setAssigneeFilter] = useState<number | 'unassigned' | ''>('')
  const [sortOption, setSortOption] = useState<SortOption>('priority_desc')

  const [editProjectOpen, setEditProjectOpen] = useState(false)
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false)

  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [defaultTaskStatus, setDefaultTaskStatus] = useState<TaskStatus>('todo')
  const [deleteTaskTarget, setDeleteTaskTarget] = useState<Task | null>(null)

  const filters = useMemo<TaskFilters>(
    () => ({
      project_id: projectId,
      status: statusFilter,
      assignee_id: assigneeFilter,
      search: search.trim() || undefined,
      ...SORT_MAP[sortOption],
    }),
    [projectId, statusFilter, assigneeFilter, search, sortOption],
  )

  const {
    data: project,
    isLoading: projectLoading,
    error: projectError,
  } = useProjectDetail(projectId)
  const { data: tasks = [], isLoading: tasksLoading } = useTasks(filters)
  const { data: users = [] } = useUsers()

  const updateProject = useUpdateProject(projectId)
  const deleteProject = useDeleteProject()
  const createTask = useCreateTask(projectId)
  const updateTask = useUpdateTask(projectId)
  const deleteTask = useDeleteTask(projectId)
  const updateTaskStatus = useUpdateTaskStatus(projectId, (msg) => showToast(msg, 'error'))

  const openCreateTask = (status: TaskStatus = 'todo') => {
    setEditingTask(null)
    setDefaultTaskStatus(status)
    setTaskModalOpen(true)
  }

  const openEditTask = (task: Task) => {
    setEditingTask(task)
    setDefaultTaskStatus(task.status)
    setTaskModalOpen(true)
  }

  const handleStatusChange = (taskId: number, status: TaskStatus) => {
    updateTaskStatus.mutate({ taskId, status })
  }

  const handleConfirmDeleteProject = async () => {
    try {
      await deleteProject.mutateAsync(projectId)
      showToast('Project deleted')
      navigate('/projects', { replace: true })
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete project', 'error')
    }
  }

  const handleConfirmDeleteTask = async () => {
    if (!deleteTaskTarget) return
    try {
      await deleteTask.mutateAsync(deleteTaskTarget.id)
      showToast(`Deleted "${deleteTaskTarget.title}"`)
      setDeleteTaskTarget(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete task', 'error')
    }
  }

  const hasActiveFilters = Boolean(search.trim() || statusFilter || assigneeFilter)

  if (projectLoading) {
    return (
      <div className="flex min-h-[20rem] items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
        Loading project...
      </div>
    )
  }

  if (projectError || !project) {
    return (
      <div className="space-y-4">
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Projects
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          Project not found or failed to load.
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-4">
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Projects
        </Link>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">{project.name}</h1>
              <ProjectStatusBadge status={project.status} />
            </div>
            <p className="mt-1.5 text-sm text-slate-500">
              {project.description || 'No description provided.'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-medium text-slate-500">
              <span>
                Owner:{' '}
                <span className="text-slate-800">{project.owner?.full_name ?? 'Unassigned'}</span>
              </span>
              <span className="text-slate-300">•</span>
              <span>To Do: {project.status_counts.todo}</span>
              <span>In Progress: {project.status_counts.in_progress}</span>
              <span>Done: {project.status_counts.done}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isManagerOrAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setEditProjectOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="h-4 w-4" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => openCreateTask('todo')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  New Task
                </button>
              </>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setDeleteProjectOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Controls toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as TaskStatus | '')}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          >
            <option value="">All statuses</option>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {TASK_STATUS_LABELS[s]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by assignee"
            value={assigneeFilter === '' ? '' : String(assigneeFilter)}
            onChange={(e) => {
              const val = e.target.value
              if (val === '') setAssigneeFilter('')
              else if (val === 'unassigned') setAssigneeFilter('unassigned')
              else setAssigneeFilter(Number(val))
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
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
            onChange={(e) => setSortOption(e.target.value as SortOption)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          >
            <option value="priority_desc">Priority: High → Low</option>
            <option value="priority_asc">Priority: Low → High</option>
            <option value="created_desc">Newest first</option>
            <option value="created_asc">Oldest first</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('')
                setStatusFilter('')
                setAssigneeFilter('')
              }}
              className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
            >
              Clear filters
            </button>
          )}
        </div>

        {/* View toggle */}
        <div
          className="inline-flex self-start rounded-xl bg-slate-100 p-1 xl:self-auto"
          role="group"
          aria-label="Switch task view"
        >
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              viewMode === 'kanban'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns3 className="h-3.5 w-3.5" />
            Kanban
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              viewMode === 'table'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Table
          </button>
        </div>
      </div>

      {/* Tasks area */}
      {tasksLoading ? (
        <div className="flex min-h-[16rem] items-center justify-center text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
          Loading tasks...
        </div>
      ) : tasks.length === 0 && viewMode === 'table' ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <Inbox className="h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            {hasActiveFilters ? 'No matching tasks' : 'No tasks yet'}
          </h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            {hasActiveFilters
              ? 'Try adjusting your search or filter selections.'
              : isManagerOrAdmin
                ? 'Add the first task to start tracking progress in this project.'
                : 'No tasks have been added to this project yet.'}
          </p>
        </div>
      ) : viewMode === 'kanban' ? (
        <KanbanBoard
          tasks={tasks}
          canManageTasks={isManagerOrAdmin}
          currentUserId={user?.id ?? -1}
          onStatusChange={handleStatusChange}
          onEdit={openEditTask}
          onDelete={setDeleteTaskTarget}
          onQuickAdd={openCreateTask}
        />
      ) : (
        <TaskTable
          tasks={tasks}
          canManageTasks={isManagerOrAdmin}
          currentUserId={user?.id ?? -1}
          onStatusChange={handleStatusChange}
          onEdit={openEditTask}
          onDelete={setDeleteTaskTarget}
        />
      )}

      {/* Modals */}
      <ProjectFormModal
        open={editProjectOpen}
        onClose={() => setEditProjectOpen(false)}
        users={users}
        initialProject={project}
        isSubmitting={updateProject.isPending}
        onSubmit={async (payload) => {
          await updateProject.mutateAsync(payload)
          showToast('Project updated')
        }}
      />

      <TaskFormModal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        users={users}
        initialTask={editingTask}
        defaultStatus={defaultTaskStatus}
        isSubmitting={createTask.isPending || updateTask.isPending}
        onSubmit={async (payload) => {
          if (editingTask) {
            await updateTask.mutateAsync({ taskId: editingTask.id, payload })
            showToast('Task updated')
          } else {
            await createTask.mutateAsync({ ...payload, project_id: projectId })
            showToast('Task created')
          }
        }}
      />

      <Modal
        open={deleteProjectOpen}
        onClose={() => setDeleteProjectOpen(false)}
        title="Delete Project"
        description="This permanently removes the project and all of its tasks."
      >
        <p className="text-sm text-slate-600">
          Delete <span className="font-semibold text-slate-900">{project.name}</span>?
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setDeleteProjectOpen(false)}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleteProject.isPending}
            onClick={handleConfirmDeleteProject}
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {deleteProject.isPending ? 'Deleting...' : 'Delete Project'}
          </button>
        </div>
      </Modal>

      <Modal
        open={Boolean(deleteTaskTarget)}
        onClose={() => setDeleteTaskTarget(null)}
        title="Delete Task"
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-slate-900">{deleteTaskTarget?.title}</span>?
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setDeleteTaskTarget(null)}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleteTask.isPending}
            onClick={handleConfirmDeleteTask}
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {deleteTask.isPending ? 'Deleting...' : 'Delete Task'}
          </button>
        </div>
      </Modal>
    </div>
  )
}
