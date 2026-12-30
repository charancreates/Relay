import {
  Archive,
  ArrowRightLeft,
  AtSign,
  CircleAlert,
  Reply,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import { formatRelativeTime, getInitials } from '../lib/format'
import type { AppNotification, NotificationType } from '../types/api'

const TYPE_STYLES: Record<NotificationType, { Icon: LucideIcon; color: string }> = {
  comment_reply: { Icon: Reply, color: 'bg-teal-700' },
  mentioned: { Icon: AtSign, color: 'bg-orange-700' },
  task_assigned: { Icon: UserPlus, color: 'bg-emerald-700' },
  task_status_changed: { Icon: ArrowRightLeft, color: 'bg-violet-700' },
  issue_raised: { Icon: CircleAlert, color: 'bg-rose-700' },
  issue_assigned: { Icon: CircleAlert, color: 'bg-rose-700' },
  project_archived: { Icon: Archive, color: 'bg-stone-700' },
}

export function NotificationToastContent({ notification }: { notification: AppNotification }) {
  const { Icon, color } = TYPE_STYLES[notification.type]
  const actorName = notification.actor?.full_name ?? ''
  // Messages start with the person's name, which is shown in bold on its own.
  const startsWithName = actorName !== '' && notification.message.startsWith(actorName)
  const action = startsWithName
    ? notification.message.slice(actorName.length)
    : notification.message

  return (
    <span className="flex items-start gap-3">
      <span className="relative shrink-0" aria-hidden="true">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-200 text-xs font-bold text-stone-700">
          {getInitials(actorName)}
        </span>
        <span
          className={`absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full text-white ring-2 ring-white ${color}`}
        >
          <Icon className="h-3 w-3" />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-snug font-normal break-words text-stone-600">
          {startsWithName && <span className="font-semibold text-stone-900">{actorName}</span>}
          {action}
        </span>
        {notification.excerpt && (
          <span className="mt-2 line-clamp-3 rounded-lg bg-stone-100 px-3 py-2 text-sm font-medium break-words text-stone-900">
            {notification.excerpt}
          </span>
        )}
        <span className="mt-1.5 block text-xs font-normal text-stone-500">
          {formatRelativeTime(notification.created_at)}
        </span>
      </span>
    </span>
  )
}
