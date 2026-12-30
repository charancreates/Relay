import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Archive,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { ProjectStatusBadge } from '../components/Badges'
import { ConfirmModal } from '../components/ConfirmModal'
import { ProjectFormModal } from '../components/ProjectFormModal'
import {
  useCreateProject,
  useDeleteProject,
  useProjects,
  useSetProjectArchived,
} from '../hooks/useProjects'
import { useUsers } from '../hooks/useUsers'
import { useAuth } from '../lib/auth'
import {
  EDITABLE_PROJECT_STATUSES,
  formatDate,
  formatEstimate,
  getInitials,
  PROJECT_STATUS_LABELS,
} from '../lib/format'
import { useToast } from '../lib/toast'
import type { Project, ProjectStatus } from '../types/api'

const PAGE_SIZE = 12

export function ProjectsPage() {
  const { user, isAdmin, isManagerOrAdmin } = useAuth()
  const { showToast } = useToast()

  const [searchParams, setSearchParams] = useSearchParams()
  const showArchived = searchParams.get('view') === 'archived'
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | ''>('')
  const [page, setPage] = useState(0)
  const [createOpen, setCreateOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null)

  const { data, isLoading, isFetching, error } = useProjects(
    showArchived ? 'archived' : statusFilter,
    PAGE_SIZE,
    page * PAGE_SIZE,
  )
  const { data: usersData } = useUsers({ activeOnly: true })
  const users = usersData?.items ?? []
  const projects = data?.items ?? []
  const total = data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const createProject = useCreateProject()
  const deleteProject = useDeleteProject()
  const setProjectArchived = useSetProjectArchived()

  const handleFilterChange = (next: ProjectStatus | '') => {
    setStatusFilter(next)
    setPage(0)
  }

  const toggleArchivedView = () => {
    setSearchParams(showArchived ? {} : { view: 'archived' })
    setPage(0)
  }

  const handleRestore = async (project: Project) => {
    try {
      await setProjectArchived.mutateAsync({ projectId: project.id, archived: false })
      showToast(`Restored "${project.name}"`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to restore project', 'error')
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteProject.mutateAsync(deleteTarget.id)
      showToast(`Deleted "${deleteTarget.name}"`)
      setDeleteTarget(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete project', 'error')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            {showArchived ? 'Archived Projects' : 'Projects'}
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            {showArchived
              ? 'Read-only projects. Restore one to work on it again.'
              : 'Browse projects, track completion progress, and open Table or Kanban views.'}
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={toggleArchivedView}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            {showArchived ? (
              <FolderKanban className="h-4 w-4 text-stone-500" />
            ) : (
              <Archive className="h-4 w-4 text-stone-500" />
            )}
            {showArchived ? 'Back to projects' : 'View archived'}
          </button>
          {isManagerOrAdmin && !showArchived && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800"
            >
              <Plus className="h-4 w-4" />
              New Project
            </button>
          )}
        </div>
      </div>

      {/* Status filter pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={showArchived ? 'hidden' : 'flex flex-wrap items-center gap-2'}>
          <button
            type="button"
            onClick={() => handleFilterChange('')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              statusFilter === ''
                ? 'bg-stone-900 text-white'
                : 'bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100'
            }`}
          >
            All
          </button>
          {EDITABLE_PROJECT_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => handleFilterChange(status)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === status
                  ? 'bg-stone-900 text-white'
                  : 'bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100'
              }`}
            >
              {PROJECT_STATUS_LABELS[status]}
            </button>
          ))}
        </div>
        <span className="text-xs font-medium text-stone-500">
          {isFetching && !isLoading ? 'Refreshing...' : `${total} ${total === 1 ? 'project' : 'projects'}`}
        </span>
      </div>

      {isLoading ? (
        <div className="grid animate-pulse grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-48 rounded-2xl border border-stone-200/80 bg-white p-5" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          Could not load projects.
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-16 text-center">
          <FolderKanban className="h-10 w-10 text-stone-300" />
          <h3 className="mt-3 text-base font-semibold text-stone-900">
            {showArchived ? 'No archived projects' : 'No projects found'}
          </h3>
          <p className="mt-1 max-w-sm text-sm text-stone-500">
            {showArchived
              ? 'Projects you archive will appear here.'
              : statusFilter
              ? `No projects match the "${PROJECT_STATUS_LABELS[statusFilter]}" status filter.`
              : 'Get started by creating your first project.'}
          </p>
        </div>
      ) : (
        <>
          <div
            className={`grid grid-cols-1 gap-4 transition-opacity md:grid-cols-2 xl:grid-cols-3 ${
              isFetching ? 'opacity-70' : 'opacity-100'
            }`}
          >
            {projects.map((project) => {
              const done = project.status_counts?.done ?? 0
              const inProgress = project.status_counts?.in_progress ?? 0
              const progressPct =
                project.task_count > 0 ? Math.round((done / project.task_count) * 100) : 0
              const inProgressPct =
                project.task_count > 0 ? Math.round((inProgress / project.task_count) * 100) : 0

              return (
                <article
                  key={project.id}
                  className="group flex flex-col justify-between rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs transition-all hover:border-orange-200 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <ProjectStatusBadge status={project.status} />
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(project)}
                          className="rounded-lg p-1.5 text-stone-400 transition-opacity hover:bg-rose-50 hover:text-rose-600 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                          aria-label={`Delete ${project.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <Link to={`/projects/${project.id}`} className="mt-3 block">
                      <h2 className="text-lg font-semibold text-stone-900 group-hover:text-orange-700">
                        {project.name}
                      </h2>
                      <p className="mt-1.5 line-clamp-2 text-sm text-stone-500">
                        {project.description || 'No description provided.'}
                      </p>
                      {project.archived_at && (
                        <p className="mt-2 text-xs text-stone-500">
                          Archived{project.archived_by ? ` by ${project.archived_by.full_name}` : ''}{' '}
                          on {formatDate(project.archived_at)}
                        </p>
                      )}
                    </Link>

                    <div className="mt-4">
                      <div className="flex items-center justify-between text-[11px] font-medium text-stone-500">
                        <span>
                          Progress
                          {project.total_estimated_hours > 0 && (
                            <span className="ml-1.5 text-stone-400">
                              • {formatEstimate(project.remaining_estimated_hours, '0h')} left
                            </span>
                          )}
                        </span>
                        <span>
                          {done}/{project.task_count} completed ({progressPct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                        <div
                          style={{ width: `${progressPct}%` }}
                          className="bg-emerald-500 transition-all duration-300"
                        />
                        <div
                          style={{ width: `${inProgressPct}%` }}
                          className="bg-amber-400 transition-all duration-300"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-stone-100 pt-4">
                    <div className="flex items-center gap-2">
                      {project.owner ? (
                        <>
                          <span className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-stone-200/85 text-[10px] font-semibold text-stone-700 ring-1 ring-stone-300/60">
                            {getInitials(project.owner.full_name)}
                          </span>
                          <span className="text-xs font-medium text-stone-600">
                            {project.owner.full_name}
                          </span>
                        </>
                      ) : (
                        <span className="text-xs text-stone-400 italic">No owner</span>
                      )}
                    </div>

                    {showArchived && isManagerOrAdmin && (
                      <button
                        type="button"
                        onClick={() => handleRestore(project)}
                        disabled={setProjectArchived.isPending}
                        aria-label={`Restore ${project.name}`}
                        className="ml-auto mr-4 inline-flex items-center gap-1 text-xs font-semibold text-stone-600 hover:text-stone-900 disabled:opacity-60"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore
                      </button>
                    )}
                    <Link
                      to={`/projects/${project.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-orange-700 hover:text-orange-800"
                    >
                      Open
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-stone-200/80 pt-4">
              <p className="text-xs text-stone-500">
                Page {page + 1} of {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <ProjectFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        users={users}
        defaultOwnerId={user?.id ?? null}
        isSubmitting={createProject.isPending}
        onSubmit={async (payload) => {
          const created = await createProject.mutateAsync(payload)
          showToast(`Created "${created.name}"`)
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Project"
        description="This permanently deletes the project and all of its tasks."
        confirmLabel="Delete Project"
        isPending={deleteProject.isPending}
        onConfirm={handleConfirmDelete}
        message={
          <>
            Are you sure you want to delete{' '}
            <span className="font-semibold text-stone-900">{deleteTarget?.name}</span>?
          </>
        }
      />
    </div>
  )
}
