import { useState, type FormEvent } from 'react'
import { Loader2, Trash2, UserPlus, Users } from 'lucide-react'
import { RoleBadge } from '../components/Badges'
import { Modal } from '../components/Modal'
import {
  useCreateTeamMember,
  useDeleteTeamMember,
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
  const { data: members = [], isLoading, error } = useUsers()
  const createMember = useCreateTeamMember()
  const updateMember = useUpdateTeamMember()
  const deleteMember = useDeleteTeamMember()

  const [addOpen, setAddOpen] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null)

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole>('employee')
  const [formError, setFormError] = useState<string | null>(null)

  const assignableRoles = isAdmin ? ADMIN_ASSIGNABLE_ROLES : MANAGER_ASSIGNABLE_ROLES

  const openAddModal = () => {
    setFullName('')
    setEmail('')
    setPassword('')
    setRole('employee')
    setFormError(null)
    setAddOpen(true)
  }

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault()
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

  const handleRoleChange = async (member: TeamMember, nextRole: UserRole) => {
    if (member.role === nextRole) return
    try {
      await updateMember.mutateAsync({ memberId: member.id, payload: { role: nextRole } })
      showToast(`Updated ${member.full_name}'s role to ${USER_ROLE_LABELS[nextRole]}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update role', 'error')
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Team</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage people and roles inside{' '}
            <span className="font-medium text-slate-700">
              {user?.organization.name ?? 'your organization'}
            </span>
            .
          </p>
        </div>
        {isManagerOrAdmin && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 self-start rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 sm:self-auto"
          >
            <UserPlus className="h-4 w-4" />
            Add Member
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="flex min-h-[16rem] items-center justify-center text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
          Loading team members...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          Could not load team members.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div className="flex items-center gap-2">
              <Users className="h-4.5 w-4.5 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                {members.length} {members.length === 1 ? 'member' : 'members'}
              </h2>
            </div>
            {!isManagerOrAdmin && (
              <span className="text-xs text-slate-500">Read-only view for Employees</span>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {members.map((member) => {
              const isSelf = member.id === user?.id
              return (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                      {getInitials(member.full_name)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900">{member.full_name}</p>
                        {isSelf && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            You
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">{member.email}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {isAdmin && !isSelf ? (
                      <select
                        aria-label={`Role for ${member.full_name}`}
                        value={member.role}
                        onChange={(e) => handleRoleChange(member, e.target.value as UserRole)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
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

                    {isAdmin && !isSelf && (
                      <button
                        type="button"
                        onClick={() => setRemoveTarget(member)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Remove ${member.full_name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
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
            <label htmlFor="member-name" className="block text-sm font-medium text-slate-700">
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
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="member-email" className="block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="member-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="sam@company.com"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="member-password" className="block text-sm font-medium text-slate-700">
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
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="member-role" className="block text-sm font-medium text-slate-700">
                Role
              </label>
              <select
                id="member-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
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
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMember.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
            >
              {createMember.isPending ? 'Adding...' : 'Add Member'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Remove Member Modal */}
      <Modal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Remove Team Member"
        description="Their assigned tasks will stay in place as unassigned."
      >
        <p className="text-sm text-slate-600">
          Remove <span className="font-semibold text-slate-900">{removeTarget?.full_name}</span>{' '}
          from this organization?
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setRemoveTarget(null)}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleteMember.isPending}
            onClick={handleConfirmRemove}
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {deleteMember.isPending ? 'Removing...' : 'Remove'}
          </button>
        </div>
      </Modal>
    </div>
  )
}
