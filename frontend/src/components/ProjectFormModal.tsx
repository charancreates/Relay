import { useEffect, useState, type FormEvent } from 'react'
import { EDITABLE_PROJECT_STATUSES, PROJECT_STATUS_LABELS } from '../lib/format'
import type { Project, ProjectCreatePayload, ProjectStatus, UserSummary } from '../types/api'
import { Modal } from './Modal'

interface ProjectFormModalProps {
  open: boolean
  onClose: () => void
  onSubmit: (payload: ProjectCreatePayload) => Promise<void>
  users: UserSummary[]
  initialProject?: Project | null
  defaultOwnerId?: number | null
  isSubmitting?: boolean
}

export function ProjectFormModal({
  open,
  onClose,
  onSubmit,
  users,
  initialProject,
  defaultOwnerId,
  isSubmitting = false,
}: ProjectFormModalProps) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<ProjectStatus>('active')
  const [ownerId, setOwnerId] = useState<string>('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setName(initialProject?.name ?? '')
    setDescription(initialProject?.description ?? '')
    setStatus(initialProject?.status ?? 'active')
    setOwnerId(
      initialProject?.owner_id !== undefined && initialProject?.owner_id !== null
        ? String(initialProject.owner_id)
        : defaultOwnerId
          ? String(defaultOwnerId)
          : '',
    )
    setError(null)
  }, [open, initialProject, defaultOwnerId])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setError('Project name must be at least 2 characters.')
      return
    }
    setError(null)
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim() ? description.trim() : null,
        status,
        owner_id: ownerId ? Number(ownerId) : null,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save project.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialProject ? 'Edit Project' : 'New Project'}
      description={
        initialProject
          ? 'Update project details, status, or owner.'
          : 'Create a project to organize tasks and track team progress.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="project-name" className="block text-sm font-medium text-stone-700">
            Name
          </label>
          <input
            id="project-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Relay Mobile App"
            className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="project-desc" className="block text-sm font-medium text-stone-700">
            Description
          </label>
          <textarea
            id="project-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional summary of scope and goals..."
            className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="project-status" className="block text-sm font-medium text-stone-700">
              Status
            </label>
            <select
              id="project-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
            >
              {EDITABLE_PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PROJECT_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="project-owner" className="block text-sm font-medium text-stone-700">
              Owner
            </label>
            <select
              id="project-owner"
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
            >
              <option value="">Unassigned</option>
              {users.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {u.full_name} ({u.role})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800 disabled:opacity-60"
          >
            {isSubmitting ? 'Saving...' : initialProject ? 'Save Changes' : 'Create Project'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
