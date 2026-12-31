import { useState, type FormEvent } from 'react'
import { KeyRound, Pencil, Trash2, UserCheck, UserMinus, UserPlus, Users } from 'lucide-react'
import { RoleBadge } from '../components/Badges'
import { ConfirmModal } from '../components/ConfirmModal'
import { Modal } from '../components/Modal'
import {
  useCreateTeamMember,
  useDeleteTeamMember,
  useResetPassword,
  useUpdateTeamMember,
  useUsers,
} from '../hooks/useUsers'
import { useAuth } from '../lib/auth'
import { getInitials, USER_ROLE_LABELS } from '../lib/format'
import { useToast } from '../lib/toast'
import type { TeamMember, UserRole } from '../types/api'

const ADMIN_ASSIGNABLE_ROLES: UserRole[] = ['employee', 'manager', 'admin']
const MANAGER_ASSIGNABLE_ROLES: UserRole[] = ['employee']

export function TeamPage() {
  const { user, isAdmin, isManagerOrAdmin } = useAuth()
  const { showToast } = useToast()
  const { data, isLoading, error } = useUsers({ activeOnly: false })
  const members = data?.items ?? []
  const createMember = useCreateTeamMember()
  const updateMember = useUpdateTeamMember()
  const deleteMember = useDeleteTeamMember()
  const resetPassword = useResetPassword()

  const [addOpen, setAddOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<TeamMember | null>(null)
  const [editName, setEditName] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null)

  const [resetTarget, setResetTarget] = useState<TeamMember | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [resetError, setResetError] = useState<string | null>(null)

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole>('employee')
  const [formError, setFormError] = useState<string | null>(null)
  const [busyMemberId, setBusyMemberId] = useState<number | null>(null)

  const assignableRoles = isAdmin ? ADMIN_ASSIGNABLE_ROLES : MANAGER_ASSIGNABLE_ROLES

  const openAddModal = () => {
    setFullName('')
    setEmail('')
    setPassword('')
    setRole('employee')
    setFormError(null)
    setAddOpen(true)
  }

  const openEditModal = (member: TeamMember) => {
    setEditTarget(member)
    setEditName(member.full_name)
    setEditError(null)
  }

  const openResetModal = (member: TeamMember) => {
    setResetTarget(member)
    setNewPassword('')
    setResetError(null)
  }

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault()
    if (!resetTarget) return
    setResetError(null)
    try {
      await resetPassword.mutateAsync({ memberId: resetTarget.id, password: newPassword })
      showToast(`Password reset for ${resetTarget.full_name}`)
      setResetTarget(null)
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Failed to reset password.')
    }
  }

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault()
    if (fullName.trim().length < 2) {
      setFormError('Full name must be at least 2 characters.')
      return
    }
    if (password.length < 8) {
      setFormError('Temporary password must be at least 8 characters.')
      return
    }
    setFormError(null)
    try {
      const created = await createMember.mutateAsync({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        role,
      })
      showToast(`Added ${created.full_name} to ${user?.organization.name ?? 'your team'}`)
      setAddOpen(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add team member.')
    }
  }

  const handleEditMember = async (e: FormEvent) => {
    e.preventDefault()
    if (!editTarget) return
    if (editName.trim().length < 2) {
      setEditError('Full name must be at least 2 characters.')
      return
    }
    setEditError(null)
    try {
      await updateMember.mutateAsync({
        memberId: editTarget.id,
        payload: { full_name: editName.trim() },
      })
      showToast('Updated member name')
      setEditTarget(null)
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update member.')
    }
  }

  const handleRoleChange = async (member: TeamMember, nextRole: UserRole) => {
    if (member.role === nextRole) return
    setBusyMemberId(member.id)
    try {
      await updateMember.mutateAsync({ memberId: member.id, payload: { role: nextRole } })
      showToast(`Updated ${member.full_name}'s role to ${USER_ROLE_LABELS[nextRole]}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update role', 'error')
    } finally {
      setBusyMemberId(null)
    }
  }

  const handleToggleActive = async (member: TeamMember) => {
    setBusyMemberId(member.id)
    try {
      const nextActive = !member.is_active
      await updateMember.mutateAsync({ memberId: member.id, payload: { is_active: nextActive } })
      showToast(
        nextActive
          ? `Reactivated ${member.full_name}`
          : `Deactivated ${member.full_name}`,
      )
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status', 'error')
    } finally {
      setBusyMemberId(null)
    }
  }

  const handleConfirmRemove = async () => {
    if (!removeTarget) return
    try {
      await deleteMember.mutateAsync(removeTarget.id)
      showToast(`Removed ${removeTarget.full_name}`)
      setRemoveTarget(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove member', 'error')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Team</h1>
          <p className="mt-1 text-sm text-stone-500">
            Manage people, access, and roles inside{' '}
            <span className="font-medium text-stone-700">
              {user?.organization.name ?? 'your organization'}
            </span>
            .
          </p>
        </div>
        {isManagerOrAdmin && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 self-start rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800 sm:self-auto"
          >
            <UserPlus className="h-4 w-4" />
            Add Member
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="animate-pulse space-y-2 rounded-2xl border border-stone-200/80 bg-white p-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 rounded-xl bg-stone-100" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          Could not load team members.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-stone-100 px-6 py-4">
            <div className="flex items-center gap-2">
              <Users className="h-4.5 w-4.5 text-orange-700" />
              <h2 className="text-sm font-semibold text-stone-900">
                {data?.total ?? members.length}{' '}
                {(data?.total ?? members.length) === 1 ? 'member' : 'members'}
              </h2>
            </div>
            {!isManagerOrAdmin && (
              <span className="text-xs text-stone-500">Read-only view for Employees</span>
            )}
          </div>

          <div className="divide-y divide-stone-100">
            {members.map((member) => {
              const isSelf = member.id === user?.id
              const isBusy = busyMemberId === member.id
              return (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-semibold ${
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
                        {isSelf && (
                          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                            You
                          </span>
                        )}
                        {!member.is_active && (
                          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-600 ring-1 ring-rose-200 ring-inset">
                            Inactive
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-stone-500">{member.email}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {isAdmin && !isSelf ? (
                      <select
                        aria-label={`Role for ${member.full_name}`}
                        disabled={isBusy}
                        value={member.role}
                        onChange={(e) => handleRoleChange(member, e.target.value as UserRole)}
                        className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none disabled:opacity-50"
                      >
                        {ADMIN_ASSIGNABLE_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {USER_ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <RoleBadge role={member.role} />
                    )}

                    {isAdmin && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditModal(member)}
                        className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-orange-700 disabled:opacity-50"
                        aria-label={`Edit ${member.full_name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}

                    {isAdmin && !isSelf && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openResetModal(member)}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-orange-700 disabled:opacity-50"
                          title="Reset password"
                          aria-label={`Reset password for ${member.full_name}`}
                        >
                          <KeyRound className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleActive(member)}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-amber-600 disabled:opacity-50"
                          title={member.is_active ? 'Deactivate member' : 'Reactivate member'}
                          aria-label={
                            member.is_active
                              ? `Deactivate ${member.full_name}`
                              : `Reactivate ${member.full_name}`
                          }
                        >
                          {member.is_active ? (
                            <UserMinus className="h-4 w-4" />
                          ) : (
                            <UserCheck className="h-4 w-4 text-emerald-600" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setRemoveTarget(member)}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                          aria-label={`Remove ${member.full_name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Add Member Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Team Member"
        description="They can sign in immediately with this email and temporary password."
      >
        <form onSubmit={handleAddMember} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="member-name" className="block text-sm font-medium text-stone-700">
              Full name
            </label>
            <input
              id="member-name"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Sam Rivera"
              className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="member-email" className="block text-sm font-medium text-stone-700">
              Email
            </label>
            <input
              id="member-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="sam@company.com"
              className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="member-password" className="block text-sm font-medium text-stone-700">
                Temporary password
              </label>
              <input
                id="member-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="member-role" className="block text-sm font-medium text-stone-700">
                Role
              </label>
              <select
                id="member-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
              >
                {assignableRoles.map((r) => (
                  <option key={r} value={r}>
                    {USER_ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMember.isPending}
              className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800 disabled:opacity-60"
            >
              {createMember.isPending ? 'Adding...' : 'Add Member'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Member Name Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Edit Team Member"
      >
        <form onSubmit={handleEditMember} className="space-y-4">
          {editError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {editError}
            </div>
          )}
          <div>
            <label htmlFor="edit-member-name" className="block text-sm font-medium text-stone-700">
              Full name
            </label>
            <input
              id="edit-member-name"
              type="text"
              required
              minLength={2}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updateMember.isPending}
              className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800 disabled:opacity-60"
            >
              {updateMember.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Reset Password"
        description={`${resetTarget?.full_name ?? 'This person'} is signed out and signs in with the new password.`}
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          {resetError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {resetError}
            </div>
          )}
          <div>
            <label htmlFor="reset-password" className="block text-sm font-medium text-stone-700">
              New temporary password
            </label>
            <input
              id="reset-password"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 characters"
              className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={resetPassword.isPending}
              className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800 disabled:opacity-60"
            >
              {resetPassword.isPending ? 'Resetting...' : 'Reset Password'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Remove Member Modal */}
      <ConfirmModal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Remove Team Member"
        description="Their assigned tasks will stay in place as unassigned."
        confirmLabel="Remove"
        pendingLabel="Removing..."
        isPending={deleteMember.isPending}
        onConfirm={handleConfirmRemove}
        message={
          <>
            Remove <span className="font-semibold text-stone-900">{removeTarget?.full_name}</span>{' '}
            from this organization?
          </>
        }
      />
    </div>
  )
}
