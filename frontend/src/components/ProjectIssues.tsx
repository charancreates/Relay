import { useState } from 'react'
import { ChevronLeft, ChevronRight, CircleAlert, Plus } from 'lucide-react'
import {
  useCreateIssue,
  useDeleteIssue,
  useIssue,
  useIssues,
  useUpdateIssue,
} from '../hooks/useIssues'
import { useAuth } from '../lib/auth'
import {
  formatRelativeTime,
  ISSUE_SEVERITIES,
  ISSUE_SEVERITY_LABELS,
  ISSUE_STATUS_LABELS,
  ISSUE_STATUSES,
} from '../lib/format'
import { useToast } from '../lib/toast'
import type {
  Issue,
  IssueFilters,
  IssueFormValues,
  IssueSeverity,
  IssueStatus,
  ProjectMember,
} from '../types/api'
import { IssueStatusBadge, SeverityBadge } from './Badges'
import { ConfirmModal } from './ConfirmModal'
import { IssueDetailDrawer } from './IssueDetailDrawer'
import { IssueFormModal } from './IssueFormModal'

interface ProjectIssuesProps {
  projectId: number
  members: ProjectMember[]
  isArchived: boolean
  selectedIssueId: number | null
  onSelect: (issueId: number | null) => void
}

const PAGE_SIZE = 20
const filterClass =
  'rounded-lg border border-stone-200/90 bg-white px-2.5 py-1.5 text-[13px] text-stone-700 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none'
const pageButtonClass =
  'inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40'

export function ProjectIssues({
  projectId,
  members,
  isArchived,
  selectedIssueId,
  onSelect,
}: ProjectIssuesProps) {
  const { user, isManagerOrAdmin } = useAuth()
  const { showToast } = useToast()
  const [filters, setFilters] = useState<IssueFilters>({})
  const [page, setPage] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Issue | null>(null)
  const [editingIssue, setEditingIssue] = useState<Issue | null>(null)

  const { data, isLoading, isError } = useIssues(projectId, filters, PAGE_SIZE, page * PAGE_SIZE)
  // Loaded on its own, because a notification can link to an issue on another page.
  const selected = useIssue(selectedIssueId)
  const createIssue = useCreateIssue()
  const updateIssue = useUpdateIssue()
  const deleteIssue = useDeleteIssue()

  const issues = data?.items ?? []
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE))
  const hasFilters = Boolean(filters.status || filters.severity || filters.assignee_id)
  const canRaise =
    !isArchived && (isManagerOrAdmin || members.some((member) => member.user.id === user?.id))

  const changeFilters = (changes: IssueFilters) => {
    setFilters({ ...filters, ...changes })
    setPage(0)
  }

  const openForm = (issue: Issue | null) => {
    setEditingIssue(issue)
    setFormOpen(true)
  }

  const handleSubmit = async (values: IssueFormValues) => {
    if (editingIssue) {
      await updateIssue.mutateAsync({ issueId: editingIssue.id, payload: values })
      showToast('Issue updated')
    } else {
      await createIssue.mutateAsync({ ...values, project_id: projectId })
      showToast('Issue raised')
    }
  }

  const handleStatusChange = (issueId: number, status: IssueStatus) =>
    updateIssue.mutate(
      { issueId, payload: { status } },
      { onError: (error) => showToast(error.message, 'error') },
    )

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteIssue.mutateAsync(deleteTarget.id)
      setDeleteTarget(null)
      onSelect(null)
      setPage(0)
      showToast('Issue deleted')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete issue', 'error')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter issues by status"
          value={filters.status ?? ''}
          onChange={(e) =>
            changeFilters({ status: (e.target.value as IssueStatus) || undefined })
          }
          className={filterClass}
        >
          <option value="">All statuses</option>
          {ISSUE_STATUSES.map((status) => (
            <option key={status} value={status}>
              {ISSUE_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter issues by severity"
          value={filters.severity ?? ''}
          onChange={(e) =>
            changeFilters({ severity: (e.target.value as IssueSeverity) || undefined })
          }
          className={filterClass}
        >
          <option value="">All severities</option>
          {ISSUE_SEVERITIES.map((severity) => (
            <option key={severity} value={severity}>
              {ISSUE_SEVERITY_LABELS[severity]}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter issues by assignee"
          value={filters.assignee_id ?? ''}
          onChange={(e) => changeFilters({ assignee_id: Number(e.target.value) || undefined })}
          className={filterClass}
        >
          <option value="">All assignees</option>
          {members.map(({ user: member }) => (
            <option key={member.id} value={member.id}>
              {member.full_name}
            </option>
          ))}
        </select>
        {canRaise && (
          <button
            type="button"
            onClick={() => openForm(null)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800"
          >
            <Plus className="h-4 w-4" />
            New Issue
          </button>
        )}
      </div>

      {isLoading ? (
        <p className="text-sm text-stone-500">Loading issues...</p>
      ) : isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          Could not load issues.
        </div>
      ) : issues.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-16 text-center">
          <CircleAlert className="h-10 w-10 text-stone-300" />
          <h3 className="mt-3 text-base font-semibold text-stone-900">
            {hasFilters ? 'No matching issues' : 'No issues yet'}
          </h3>
          <p className="mt-1 text-sm text-stone-500">
            {hasFilters
              ? 'Try changing the filters.'
              : canRaise
                ? 'Raise an issue when something in this project is not working.'
                : 'Project members can raise issues here.'}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xs">
          {issues.map((issue) => (
            <li key={issue.id}>
              <button
                type="button"
                onClick={() => onSelect(issue.id)}
                className="flex w-full flex-col gap-2 px-5 py-4 text-left hover:bg-stone-50 sm:flex-row sm:items-center sm:gap-4"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-stone-900">
                    {issue.title}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-stone-500">
                    #{issue.id} raised by {issue.reporter?.full_name ?? 'a removed user'}{' '}
                    {formatRelativeTime(issue.created_at)}
                    {issue.task && `, about "${issue.task.title}"`}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="text-xs text-stone-600">
                    {issue.assignee?.full_name ?? 'Unassigned'}
                  </span>
                  <SeverityBadge severity={issue.severity} />
                  <IssueStatusBadge status={issue.status} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-stone-500">
            Page {page + 1} of {totalPages}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
              className={pageButtonClass}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage(page + 1)}
              className={pageButtonClass}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {selectedIssueId !== null && selected.data && (
        <IssueDetailDrawer
          key={selected.data.id}
          issue={selected.data}
          isSaving={updateIssue.isPending}
          onClose={() => {
            // Escape in a dialog on top should close only that dialog.
            if (!formOpen && !deleteTarget) onSelect(null)
          }}
          onEdit={() => openForm(selected.data)}
          onDelete={() => setDeleteTarget(selected.data)}
          onStatusChange={(status) => handleStatusChange(selected.data.id, status)}
        />
      )}

      <IssueFormModal
        open={formOpen}
        projectId={projectId}
        members={members}
        initialIssue={editingIssue}
        isSubmitting={createIssue.isPending || updateIssue.isPending}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSubmit}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete Issue"
        confirmLabel="Delete Issue"
        isPending={deleteIssue.isPending}
        onConfirm={handleDelete}
        message={
          <>
            Delete <span className="font-semibold text-stone-900">{deleteTarget?.title}</span> with
            its comments and history? This cannot be undone. To keep them, close the issue instead.
          </>
        }
      />
    </div>
  )
}
