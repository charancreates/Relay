import { History, Loader2 } from 'lucide-react'
import { formatRelativeTime } from '../lib/format'

interface ActivityLogProps<T> {
  entries: T[] | undefined
  isLoading: boolean
  describe: (entry: T) => string
}

export function ActivityLog<T extends { id: number; created_at: string }>({
  entries = [],
  isLoading,
  describe,
}: ActivityLogProps<T>) {
  return (
    <section>
      <div className="flex items-center gap-2">
        <History className="h-4 w-4 text-orange-700" />
        <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Activity</h3>
      </div>

      {isLoading ? (
        <div className="mt-3 flex items-center gap-2 text-xs text-stone-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-700" />
          Loading history...
        </div>
      ) : entries.length === 0 ? (
        <p className="mt-3 text-xs text-stone-400">No activity recorded yet.</p>
      ) : (
        <ol className="mt-3 space-y-3 border-l-2 border-stone-100 pl-4">
          {entries.map((entry) => (
            <li key={entry.id} className="relative text-xs">
              <span className="absolute top-1 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-white bg-orange-500" />
              <p className="font-medium text-stone-800">{describe(entry)}</p>
              <p className="mt-0.5 text-[11px] text-stone-400">
                {formatRelativeTime(entry.created_at)}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
