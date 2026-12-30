import { useEffect, useState, type FormEvent } from 'react'
import {
  useAddProjectMember,
  useProjectMembers,
  useRemoveProjectMember,
} from '../hooks/useProjectMembers'
import { getInitials } from '../lib/format'
import type { UserSummary } from '../types/api'
import { RoleBadge } from './Badges'
import { Modal } from './Modal'

interface ProjectMembersModalProps {
  open: boolean
  projectId: number
  users: UserSummary[]
  canManage: boolean
  onClose: () => void
}

export function ProjectMembersModal({
  open,
  projectId,
  users,
  canManage,
  onClose,
}: ProjectMembersModalProps) {
  const { data: members, isLoading, isError } = useProjectMembers(projectId)
  const addMember = useAddProjectMember(projectId)
  const removeMember = useRemoveProjectMember(projectId)
  const [selectedUserId, setSelectedUserId] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setSelectedUserId('')
    setError(null)
  }, [open])

  const memberIds = new Set(members?.map((member) => member.user.id))
  const availableUsers = users.filter((user) => !memberIds.has(user.id))
  const isPending = addMember.isPending || removeMember.isPending

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (!selectedUserId) return
    setError(null)
    try {
      await addMember.mutateAsync(Number(selectedUserId))
      setSelectedUserId('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add member.')
    }
  }

  const handleRemove = async (userId: number) => {
    setError(null)
    try {
      await removeMember.mutateAsync(userId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove member.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Project Members"
      description="The owner and task assignees are added automatically."
    >
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        {canManage && members && (
          <form onSubmit={handleAdd} className="flex gap-2">
            <select
              aria-label="Person to add"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              disabled={availableUsers.length === 0}
              className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none disabled:opacity-60"
            >
              <option value="">
                {availableUsers.length === 0 ? 'Everyone is already a member' : 'Choose a person'}
              </option>
              {availableUsers.map((user) => (
                <option key={user.id} value={String(user.id)}>
                  {user.full_name} ({user.role})
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!selectedUserId || isPending}
              className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800 disabled:opacity-60"
            >
              Add
            </button>
          </form>
        )}

        {isLoading && <p className="text-sm text-stone-500">Loading members...</p>}
        {isError && <p className="text-sm text-rose-700">Failed to load members.</p>}
        {members?.length === 0 && <p className="text-sm text-stone-500">No members yet.</p>}

        <ul className="max-h-80 divide-y divide-stone-100 overflow-y-auto">
          {members?.map(({ user, is_owner }) => (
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
                <p className="truncate text-xs text-stone-500">{user.email}</p>
              </div>
              <RoleBadge role={user.role} />
              {is_owner ? (
                <span className="text-xs font-semibold text-stone-500">Owner</span>
              ) : (
                canManage && (
                  <button
                    type="button"
                    onClick={() => handleRemove(user.id)}
                    disabled={isPending}
                    aria-label={`Remove ${user.full_name}`}
                    className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                  >
                    Remove
                  </button>
                )
              )}
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}
