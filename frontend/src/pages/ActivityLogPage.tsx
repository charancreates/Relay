import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  FolderKanban,
  ListTodo,
  Paperclip,
  ScrollText,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useAuditLogs } from '../hooks/useAuditLogs'
import { useUsers } from '../hooks/useUsers'
import { useAuth } from '../lib/auth'
import type { AuditCategory, AuditLogEntry } from '../types/api'

const PAGE_SIZE = 50

const CATEGORIES: Record<AuditCategory, { label: string; Icon: LucideIcon; color: string }> = {
  project: { label: 'Projects', Icon: FolderKanban, color: 'bg-orange-50 text-orange-700' },
  task: { label: 'Tasks', Icon: ListTodo, color: 'bg-emerald-50 text-emerald-700' },
  issue: { label: 'Issues', Icon: CircleAlert, color: 'bg-rose-50 text-rose-700' },
  file: { label: 'Files', Icon: Paperclip, color: 'bg-sky-50 text-sky-700' },
  team: { label: 'Team', Icon: Users, color: 'bg-violet-50 text-violet-700' },
}
const FILTERS: { value: AuditCategory | ''; label: string }[] = [
  { value: '', label: 'All' },
  ...(Object.keys(CATEGORIES) as AuditCategory[]).map((value) => ({
    value,
    label: CATEGORIES[value].label,
  })),
]

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

function groupByDay(entries: AuditLogEntry[]) {
  const days: { day: string; entries: AuditLogEntry[] }[] = []
  for (const entry of entries) {
    const day = formatDay(entry.created_at)
    const last = days[days.length - 1]
    if (last?.day === day) last.entries.push(entry)
    else days.push({ day, entries: [entry] })
  }
  return days
}

/** Everything people did in the organization. Admins only. */
export function ActivityLogPage() {
  const { isAdmin } = useAuth()
  const [category, setCategory] = useState<AuditCategory | ''>('')
  const [actorId, setActorId] = useState<number | null>(null)
  const [page, setPage] = useState(0)
  const { data: usersData } = useUsers()
  const { data, isLoading, isError } = useAuditLogs(
    { category, actorId, limit: PAGE_SIZE, offset: page * PAGE_SIZE },
    isAdmin,
  )

  if (!isAdmin) return <Navigate to="/" replace />

  const total = data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const pageButtonClass =
    'inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40'

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">Activity Log</h1>
        <p className="mt-1 text-sm text-stone-500">
          Everything people do in this organization. Only admins can see this.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by type">
          {FILTERS.map(({ value, label }) => (
            <button
              key={label}
              type="button"
              aria-pressed={category === value}
              onClick={() => {
                setCategory(value)
                setPage(0)
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                category === value
                  ? 'bg-stone-900 text-white'
                  : 'bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          aria-label="Filter by person"
          value={actorId ?? ''}
          onChange={(e) => {
            setActorId(Number(e.target.value) || null)
            setPage(0)
          }}
          className="rounded-lg border border-stone-200/90 bg-white px-2.5 py-1.5 text-[13px] text-stone-700 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none sm:ml-auto"
        >
          <option value="">Everyone</option>
          {usersData?.items.map((user) => (
            <option key={user.id} value={user.id}>
              {user.full_name}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <p className="text-sm text-stone-500">Loading activity...</p>
      ) : isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          Could not load the activity log.
        </div>
      ) : total === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-16 text-center">
          <ScrollText className="h-10 w-10 text-stone-300" />
          <h2 className="mt-3 text-base font-semibold text-stone-900">No activity found</h2>
        </div>
      ) : (
        groupByDay(data?.items ?? []).map(({ day, entries }) => (
          <section key={day}>
            <h2 className="mb-2 text-xs font-semibold text-stone-500">{day}</h2>
            <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xs">
              {entries.map((entry) => {
                const { label, Icon, color } = CATEGORIES[entry.category]
                return (
                  <li key={entry.id} className="flex items-center gap-3 px-5 py-3">
                    <span
                      title={label}
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${color}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <p className="min-w-0 flex-1 text-sm break-words text-stone-600">
                      <span className="font-semibold text-stone-900">{entry.actor_name}</span>{' '}
                      {entry.message}
                    </p>
                    {entry.project_id && (
                      <Link
                        to={`/projects/${entry.project_id}`}
                        className="hidden shrink-0 text-xs font-semibold text-orange-700 hover:underline sm:block"
                      >
                        Open project
                      </Link>
                    )}
                    <time
                      dateTime={entry.created_at}
                      className="shrink-0 text-right text-xs text-stone-500 tabular-nums sm:w-16"
                    >
                      {formatTime(entry.created_at)}
                    </time>
                  </li>
                )
              })}
            </ul>
          </section>
        ))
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
    </div>
  )
}
