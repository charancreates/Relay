import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Archive,
  ArrowLeft,
  CircleAlert,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Inbox,
  ListTodo,
  Loader2,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Table2,
  Trash2,
  Users,
} from 'lucide-react'
import { AttachmentList } from '../components/AttachmentList'
import { ProjectStatusBadge } from '../components/Badges'
import { ConfirmModal } from '../components/ConfirmModal'
import { KanbanBoard } from '../components/KanbanBoard'
import { Modal } from '../components/Modal'
import { ProjectFormModal } from '../components/ProjectFormModal'
import { ProjectIssues } from '../components/ProjectIssues'
import { ProjectMembersModal } from '../components/ProjectMembersModal'
import { TaskDetailDrawer } from '../components/TaskDetailDrawer'
import { TaskFormModal } from '../components/TaskFormModal'
import { TaskTable } from '../components/TaskTable'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useAttachments } from '../hooks/useAttachments'
import { useMoveTask, useProjectBoard } from '../hooks/useProjectBoard'
import { useProjectMembers } from '../hooks/useProjectMembers'
import {
  useDeleteProject,
  useProjectDetail,
  useSetProjectArchived,
  useUpdateProject,
} from '../hooks/useProjects'
import {
  useCreateTask,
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
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
} from '../lib/format'
import { useToast } from '../lib/toast'
import type { BoardFilters, Task, TaskFilters, TaskPriority, TaskStatus } from '../types/api'

type ViewMode = 'table' | 'kanban'
type SortOption =
  | 'created_desc'
  | 'created_asc'
  | 'priority_desc'
  | 'priority_asc'
  | 'due_asc'
  | 'due_desc'
  | 'estimate_desc'
  | 'estimate_asc'

const PAGE_SIZE = 100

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

export function ProjectDetailPage() {
  const { projectId: projectIdParam } = useParams<{ projectId: string }>()
  const projectId = Number(projectIdParam)
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, isAdmin, isManagerOrAdmin } = useAuth()
  const { showToast } = useToast()

  // Initialize controls from URL query params so refreshes and shared links preserve state.
  const viewMode = (searchParams.get('view') === 'table' ? 'table' : 'kanban') as ViewMode
  const isIssuesTab = searchParams.get('tab') === 'issues'
  const isKanban = viewMode === 'kanban'
  const statusFilter = (
    TASK_STATUSES.includes(searchParams.get('status') as TaskStatus)
      ? (searchParams.get('status') as TaskStatus)
      : ''
  )
  const priorityFilter = (
    TASK_PRIORITIES.includes(searchParams.get('priority') as TaskPriority)
      ? (searchParams.get('priority') as TaskPriority)
      : ''
  )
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

  const [editProjectOpen, setEditProjectOpen] = useState(false)
  const [filesOpen, setFilesOpen] = useState(false)
  const [membersOpen, setMembersOpen] = useState(false)
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false)
  const [archiveProjectOpen, setArchiveProjectOpen] = useState(false)
  const [actionsOpen, setActionsOpen] = useState(false)
  const actionsMenuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!actionsOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
        setActionsOpen(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActionsOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleKey)
    }
  }, [actionsOpen])

  // Kept in the URL so that a notification can link straight to a task.
  const selectedTaskId = Number(searchParams.get('task')) || null
  const setSelectedTaskId = (taskId: number | null) =>
    updateParam({ task: taskId === null ? null : String(taskId) })
  const selectedIssueId = Number(searchParams.get('issue')) || null
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [defaultTaskStatus, setDefaultTaskStatus] = useState<TaskStatus>('todo')
  const [deleteTaskTarget, setDeleteTaskTarget] = useState<Task | null>(null)

  const filters = useMemo<TaskFilters>(
    () => ({
      project_id: projectId,
      status: statusFilter,
      priority: priorityFilter,
      assignee_id: assigneeFilter,
      search: debouncedSearch.trim() || undefined,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      ...SORT_MAP[sortOption],
    }),
    [projectId, statusFilter, priorityFilter, assigneeFilter, debouncedSearch, sortOption, page],
  )

  const {
    data: project,
    isLoading: projectLoading,
    error: projectError,
  } = useProjectDetail(projectId)
  const {
    data: tasksData,
    isLoading: tableLoading,
    isPlaceholderData: tableIsPlaceholder,
  } = useTasks(filters, !isKanban)
  const boardFilters = useMemo<BoardFilters>(
    () => ({
      priority: priorityFilter,
      assignee_id: assigneeFilter,
      search: debouncedSearch.trim() || undefined,
    }),
    [priorityFilter, assigneeFilter, debouncedSearch],
  )
  const board = useProjectBoard(projectId, boardFilters, isKanban)
  const { data: files } = useAttachments({ project_id: projectId })
  const { data: members } = useProjectMembers(projectId)
  const { data: usersData } = useUsers({ activeOnly: true })
  const users = usersData?.items ?? []
  const tasks = (isKanban ? board.data : tasksData?.items) ?? []
  const tasksLoading = isKanban ? board.isLoading : tableLoading
  const tasksArePlaceholder = isKanban ? board.isPlaceholderData : tableIsPlaceholder
  const totalTasks = tasksData?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(totalTasks / PAGE_SIZE))

  // Always derive the drawer task from live query cache so optimistic updates reflect immediately.
  const selectedTask = selectedTaskId ? tasks.find((t) => t.id === selectedTaskId) ?? null : null

  const updateProject = useUpdateProject(projectId)
  const deleteProject = useDeleteProject()
  const setProjectArchived = useSetProjectArchived()
  const createTask = useCreateTask(projectId)
  const updateTask = useUpdateTask(projectId)
  const deleteTask = useDeleteTask(projectId)
  const updateTaskStatus = useUpdateTaskStatus(projectId, (msg) => showToast(msg, 'error'))
  const moveTask = useMoveTask(projectId, (msg) => showToast(msg, 'error'))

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
    if (isKanban) moveTask.mutate({ taskId, status, beforeTaskId: null })
    else updateTaskStatus.mutate({ taskId, status })
  }

  const handleSetArchived = async (archived: boolean) => {
    try {
      await setProjectArchived.mutateAsync({ projectId, archived })
      showToast(archived ? 'Project archived' : 'Project restored')
      setArchiveProjectOpen(false)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update project', 'error')
    }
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
      if (selectedTaskId === deleteTaskTarget.id) setSelectedTaskId(null)
      setDeleteTaskTarget(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete task', 'error')
    }
  }

  const hasActiveFilters = Boolean(
    searchInput.trim() || statusFilter || priorityFilter || assigneeFilter,
  )

  if (projectLoading) {
    return (
      <div className="flex min-h-[20rem] items-center justify-center text-stone-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-orange-700" />
        Loading project...
      </div>
    )
  }

  if (projectError || !project) {
    return (
      <div className="space-y-4">
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-orange-700"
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

  const isArchived = project.status === 'archived'
  const canEdit = isManagerOrAdmin && !isArchived

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-4">
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 hover:text-orange-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Projects
        </Link>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-stone-900">{project.name}</h1>
              <ProjectStatusBadge status={project.status} />
            </div>
            <p className="mt-1.5 text-sm text-stone-500">
              {project.description || 'No description provided.'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-medium text-stone-500">
              <span>
                Owner:{' '}
                <span className="text-stone-800">{project.owner?.full_name ?? 'Unassigned'}</span>
              </span>
              <span className="text-stone-300">•</span>
              {TASK_STATUSES.map((status) => (
                <span key={status}>
                  {TASK_STATUS_LABELS[status]}: {project.status_counts[status]}
                </span>
              ))}
              {project.total_estimated_hours > 0 && (
                <>
                  <span className="text-stone-300">•</span>
                  <span className="font-semibold text-orange-800">
                    Est. remaining: {formatEstimate(project.remaining_estimated_hours, '0h')} /{' '}
                    {formatEstimate(project.total_estimated_hours, '0h')}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMembersOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-[0_1px_2px_rgba(28,25,23,0.04)] hover:bg-stone-50"
            >
              <Users className="h-3.5 w-3.5 text-stone-500" />
              Members{members ? ` (${members.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setFilesOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-[0_1px_2px_rgba(28,25,23,0.04)] hover:bg-stone-50"
            >
              <Paperclip className="h-3.5 w-3.5 text-stone-500" />
              Files{files ? ` (${files.length})` : ''}
            </button>
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => setEditProjectOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-[0_1px_2px_rgba(28,25,23,0.04)] hover:bg-stone-50"
                >
                  <Pencil className="h-3.5 w-3.5 text-stone-500" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => openCreateTask('todo')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800"
                >
                  <Plus className="h-4 w-4" />
                  New Task
                </button>
              </>
            )}

            {(tasks.length > 0 || canEdit || isAdmin) && (
              <div ref={actionsMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setActionsOpen((prev) => !prev)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-600 shadow-[0_1px_2px_rgba(28,25,23,0.04)] hover:bg-stone-50 hover:text-stone-900"
                  aria-label="More project actions"
                  aria-haspopup="menu"
                  aria-expanded={actionsOpen}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>

                {actionsOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 z-30 mt-1.5 w-44 overflow-hidden rounded-xl border border-stone-200 bg-white py-1 shadow-lg"
                  >
                    {tasks.length > 0 && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsOpen(false)
                          exportTasksCsv(
                            tasks,
                            `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-tasks.csv`,
                          )
                        }}
                        className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-stone-700 hover:bg-stone-50"
                      >
                        <Download className="h-3.5 w-3.5 text-stone-400" />
                        Export CSV
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsOpen(false)
                          setArchiveProjectOpen(true)
                        }}
                        className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-stone-700 hover:bg-stone-50"
                      >
                        <Archive className="h-3.5 w-3.5 text-stone-400" />
                        Archive project
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsOpen(false)
                          setDeleteProjectOpen(true)
                        }}
                        className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete project
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {isArchived && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-100 px-4 py-3 text-sm text-stone-600">
          <p>
            Archived{project.archived_by ? ` by ${project.archived_by.full_name}` : ''} on{' '}
            {formatDate(project.archived_at)}. This project, its tasks and
            its issues are read-only.
          </p>
          {isManagerOrAdmin && (
            <button
              type="button"
              onClick={() => handleSetArchived(false)}
              disabled={setProjectArchived.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5 text-stone-500" />
              Restore project
            </button>
          )}
        </div>
      )}

      <nav className="flex gap-6 border-b border-stone-200" aria-label="Project sections">
        {[
          { label: 'Tasks', tab: null, isActive: !isIssuesTab, Icon: ListTodo },
          { label: 'Issues', tab: 'issues', isActive: isIssuesTab, Icon: CircleAlert },
        ].map(({ label, tab, isActive, Icon }) => (
          <button
            key={label}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => updateParam({ tab, task: null, issue: null })}
            className={`-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-sm font-semibold ${
              isActive
                ? 'border-orange-700 text-stone-900'
                : 'border-transparent text-stone-500 hover:text-stone-900'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </nav>

      {isIssuesTab ? (
        <ProjectIssues
          projectId={projectId}
          members={members ?? []}
          isArchived={isArchived}
          selectedIssueId={selectedIssueId}
          onSelect={(issueId) =>
            updateParam({ issue: issueId === null ? null : String(issueId) })
          }
        />
      ) : (
        <>
          {/* Borderless toolbar directly on canvas — single clean row on desktop */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
              <div className="relative min-w-[180px] flex-1 lg:max-w-[240px]">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search tasks..."
                  className="w-full rounded-lg border border-stone-200/90 bg-white py-1.5 pr-3 pl-8 text-[13px] text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none"
                />
              </div>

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
                hidden={isKanban}
                value={sortOption}
                onChange={(e) => updateParam({ sort: e.target.value, page: null })}
                className="rounded-lg border border-stone-200/90 bg-white px-2.5 py-1.5 text-[13px] text-stone-700 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none"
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

              {/* View toggle pinned to the right on the same row */}
              <div
                className="ml-auto inline-flex shrink-0 rounded-lg bg-[#E9E6DE] p-0.5"
                role="group"
                aria-label="Switch task view"
              >
                <button
                  type="button"
                  onClick={() => updateParam({ view: 'kanban' })}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all ${
                    viewMode === 'kanban'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Columns3 className="h-3.5 w-3.5" />
                  Kanban
                </button>
                <button
                  type="button"
                  onClick={() => updateParam({ view: 'table' })}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all ${
                    viewMode === 'table'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  Table
                </button>
              </div>
            </div>

            {/* Subtle bar ONLY when switching search/filter/sort — never during Kanban drag */}
            <div className="h-0.5 w-full overflow-hidden rounded-full bg-transparent">
              {tasksArePlaceholder && (
                <div className="h-full w-full animate-pulse rounded-full bg-orange-500/65" />
              )}
            </div>
          </div>

          {/* Tasks area */}
          {tasksLoading ? (
            <div className="grid animate-pulse grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-80 rounded-2xl border border-stone-200/80 bg-stone-100/70" />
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
                  : canEdit
                    ? 'Add the first task to start tracking progress in this project.'
                    : 'No tasks have been added to this project yet.'}
              </p>
              {!hasActiveFilters && canEdit && (
                <button
                  type="button"
                  onClick={() => openCreateTask('todo')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800"
                >
                  <Plus className="h-4 w-4" />
                  Create first task
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {isKanban ? (
                <KanbanBoard
                  tasks={tasks}
                  canManageTasks={canEdit}
                  currentUserId={user?.id ?? -1}
                  activeStatusFilter={statusFilter}
                  onMove={(taskId, status, beforeTaskId) =>
                    moveTask.mutate({ taskId, status, beforeTaskId })
                  }
                  onSelect={(task) => setSelectedTaskId(task.id)}
                  onEdit={openEditTask}
                  onDelete={setDeleteTaskTarget}
                  onQuickAdd={isArchived ? undefined : openCreateTask}
                />
              ) : (
                <TaskTable
                  tasks={tasks}
                  canManageTasks={canEdit}
                  currentUserId={user?.id ?? -1}
                  onStatusChange={handleStatusChange}
                  onSelect={(task) => setSelectedTaskId(task.id)}
                  onEdit={openEditTask}
                  onDelete={setDeleteTaskTarget}
                />
              )}

              {!isKanban && totalPages > 1 && (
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
        </>
      )}

      {/* Detail Slide-Over Drawer with Activity Log */}
      <TaskDetailDrawer
        task={selectedTask}
        canManageTasks={canEdit}
        currentUserId={user?.id ?? -1}
        onClose={() => setSelectedTaskId(null)}
        onStatusChange={handleStatusChange}
        onEdit={(task) => openEditTask(task)}
        onDelete={(task) => setDeleteTaskTarget(task)}
      />

      {/* Modals */}
      <ProjectMembersModal
        open={membersOpen}
        projectId={projectId}
        users={users}
        canManage={canEdit}
        onClose={() => setMembersOpen(false)}
      />

      <Modal
        open={filesOpen}
        onClose={() => setFilesOpen(false)}
        title="Project Files"
        description="Files about the whole project. Files on a task are in its details."
      >
        <div className="max-h-[65vh] overflow-y-auto">
          <AttachmentList projectId={projectId} isReadOnly={isArchived} />
        </div>
      </Modal>

      <ConfirmModal
        open={archiveProjectOpen}
        onClose={() => setArchiveProjectOpen(false)}
        title="Archive Project"
        confirmLabel="Archive Project"
        pendingLabel="Archiving..."
        isPending={setProjectArchived.isPending}
        onConfirm={() => handleSetArchived(true)}
        message={
          <>
            <span className="font-semibold text-stone-900">{project.name}</span> will move to the
            archived list, and its tasks and issues will become read-only. Nothing is deleted, and
            you can restore it at any time.
          </>
        }
      />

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

      <ConfirmModal
        open={deleteProjectOpen}
        onClose={() => setDeleteProjectOpen(false)}
        title="Delete Project"
        description="This permanently removes the project with all of its tasks, issues and files."
        confirmLabel="Delete Project"
        isPending={deleteProject.isPending}
        onConfirm={handleConfirmDeleteProject}
        message={
          <>
            Delete <span className="font-semibold text-stone-900">{project.name}</span>?
          </>
        }
      />

      <ConfirmModal
        open={Boolean(deleteTaskTarget)}
        onClose={() => setDeleteTaskTarget(null)}
        title="Delete Task"
        confirmLabel="Delete Task"
        isPending={deleteTask.isPending}
        onConfirm={handleConfirmDeleteTask}
        message={
          <>
            Are you sure you want to delete{' '}
            <span className="font-semibold text-stone-900">{deleteTaskTarget?.title}</span>?
          </>
        }
      />
    </div>
  )
}
