import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck, ChevronLeft, ChevronRight } from 'lucide-react'
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadNotificationCount,
} from '../hooks/useNotifications'
import { formatRelativeTime, getInitials } from '../lib/format'
import { useToast } from '../lib/toast'
import type { AppNotification } from '../types/api'

const PAGE_SIZE = 20

function getNotificationLink(notification: AppNotification): string {
  const project = `/projects/${notification.project_id}`
  if (notification.issue_id) return `${project}?tab=issues&issue=${notification.issue_id}`
  return notification.task_id ? `${project}?task=${notification.task_id}` : project
}

export function NotificationsPage() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [page, setPage] = useState(0)

  const { data, isLoading, isError } = useNotifications(unreadOnly, PAGE_SIZE, page * PAGE_SIZE)
  const unreadCount = useUnreadNotificationCount()
  const markRead = useMarkNotificationRead()
  const markAllRead = useMarkAllNotificationsRead()

  const notifications = data?.items ?? []
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE))
  const showError = (error: Error) => showToast(error.message, 'error')

  const handleOpen = (notification: AppNotification) => {
    if (!notification.read_at) markRead.mutate(notification.id)
    navigate(getNotificationLink(notification))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Notifications</h1>
          <p className="mt-1 text-sm text-stone-500">
            {unreadCount === 0 ? "You're all caught up." : `${unreadCount} unread`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => markAllRead.mutate(undefined, { onError: showError })}
          disabled={unreadCount === 0 || markAllRead.isPending}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50 sm:self-auto"
        >
          <CheckCheck className="h-4 w-4 text-stone-500" />
          Mark all as read
        </button>
      </div>

      <div className="flex gap-2" role="group" aria-label="Filter notifications">
        {[
          { label: 'All', value: false },
          { label: 'Unread', value: true },
        ].map(({ label, value }) => (
          <button
            key={label}
            type="button"
            aria-pressed={unreadOnly === value}
            onClick={() => {
              setUnreadOnly(value)
              setPage(0)
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              unreadOnly === value
                ? 'bg-stone-900 text-white'
                : 'bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-stone-500">Loading notifications...</p>
      ) : isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          Could not load notifications.
        </div>
      ) : notifications.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-16 text-center">
          <Bell className="h-10 w-10 text-stone-300" />
          <h2 className="mt-3 text-base font-semibold text-stone-900">
            {unreadOnly ? 'No unread notifications' : 'No notifications yet'}
          </h2>
          <p className="mt-1 text-sm text-stone-500">
            You will be told here when work that involves you changes.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xs">
          {notifications.map((notification) => {
            const isUnread = !notification.read_at
            return (
              <li
                key={notification.id}
                className={`flex items-center gap-3 px-5 py-4 ${isUnread ? 'bg-orange-50/50' : ''}`}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${isUnread ? 'bg-orange-600' : 'bg-transparent'}`}
                  aria-hidden="true"
                />
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-200 text-xs font-semibold text-stone-700"
                  aria-hidden="true"
                >
                  {getInitials(notification.actor?.full_name ?? '')}
                </span>
                <button
                  type="button"
                  onClick={() => handleOpen(notification)}
                  className="min-w-0 flex-1 text-left"
                >
                  <span
                    className={`block text-sm hover:text-orange-700 ${
                      isUnread ? 'font-semibold text-stone-900' : 'text-stone-600'
                    }`}
                  >
                    {isUnread && <span className="sr-only">Unread: </span>}
                    {notification.message}
                  </span>
                  <span className="mt-0.5 block text-xs text-stone-500">
                    {formatRelativeTime(notification.created_at)}
                  </span>
                </button>
                {isUnread && (
                  <button
                    type="button"
                    onClick={() => markRead.mutate(notification.id, { onError: showError })}
                    className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                  >
                    Mark as read
                  </button>
                )}
              </li>
            )
          })}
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
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage(page + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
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
