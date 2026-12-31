import { Bell } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  useMarkAllNotificationsRead,
  useNotifications,
  useOpenNotification,
  useUnreadNotificationCount,
} from '../hooks/useNotifications'
import { useToast } from '../lib/toast'
import { NotificationContent } from './NotificationContent'

const WIDGET_SIZE = 5

/** The latest notifications, for the dashboard. */
export function NotificationsWidget() {
  const { showToast } = useToast()
  const { data, isLoading, isError } = useNotifications(false, WIDGET_SIZE, 0)
  const unreadCount = useUnreadNotificationCount()
  const openNotification = useOpenNotification()
  const markAllRead = useMarkAllNotificationsRead()
  const notifications = data?.items ?? []

  return (
    <section className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xs">
      <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-5 py-4">
        <div className="flex items-center gap-2">
          <Bell className="h-4.5 w-4.5 text-orange-700" />
          <h2 className="text-base font-semibold text-stone-900">Notifications</h2>
          {unreadCount > 0 && (
            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-800">
              {unreadCount} new
            </span>
          )}
        </div>
        <Link to="/notifications" className="text-xs font-semibold text-orange-700 hover:underline">
          View all
        </Link>
      </div>

      {isLoading ? (
        <p className="px-6 py-5 text-sm text-stone-500">Loading notifications...</p>
      ) : isError ? (
        <p className="px-6 py-5 text-sm text-rose-700">Could not load notifications.</p>
      ) : notifications.length === 0 ? (
        <p className="px-6 py-5 text-sm text-stone-500">No notifications yet.</p>
      ) : (
        <ul className="divide-y divide-stone-100">
          {notifications.map((notification) => (
            <li key={notification.id}>
              <button
                type="button"
                onClick={() => openNotification(notification)}
                className={`block w-full px-5 py-3 text-left transition-colors hover:bg-stone-50 ${
                  notification.read_at ? '' : 'bg-orange-50/60'
                }`}
              >
                {!notification.read_at && <span className="sr-only">Unread: </span>}
                <NotificationContent notification={notification} compact />
              </button>
            </li>
          ))}
        </ul>
      )}

      {unreadCount > 0 && (
        <button
          type="button"
          onClick={() =>
            markAllRead.mutate(undefined, {
              onError: (error) => showToast(error.message, 'error'),
            })
          }
          disabled={markAllRead.isPending}
          className="w-full border-t border-stone-100 px-6 py-3 text-xs font-semibold text-stone-600 hover:text-stone-900 disabled:opacity-50"
        >
          Mark all as read
        </button>
      )}
    </section>
  )
}
