import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { NotificationContent } from '../components/NotificationContent'
import { apiRequest, LIVE_REFRESH_MS } from '../lib/api'
import { useToast } from '../lib/toast'
import type { AppNotification, NotificationType, PaginatedResponse } from '../types/api'

const MAX_POPUPS = 3
// More than can pop up, so other new notifications do not push a mention out of the list.
const LATEST_COUNT = 20
// Only what is said to this person directly pops up. The rest waits in the list.
const POPUP_TYPES: NotificationType[] = ['mentioned', 'comment_reply']
// What a notification can be about. Open forms are not refreshed, to keep unsaved text.
const CHANGED_DATA = [
  'notifications',
  'task-comments',
  'task-activity',
  'tasks',
  'board',
  'issue-comments',
  'issue',
  'issues',
  'attachments',
]

/** The newest unread notifications and the unread total, checked again and again. */
function useLatestUnread() {
  return useQuery({
    queryKey: ['notifications', 'latest'],
    queryFn: () =>
      apiRequest<PaginatedResponse<AppNotification>>(
        `/notifications?unread_only=true&limit=${LATEST_COUNT}`,
      ),
    refetchInterval: LIVE_REFRESH_MS,
    // Checking stops in a background tab, so check at once when the user comes back.
    refetchOnWindowFocus: 'always',
  })
}

export function useUnreadNotificationCount() {
  return useLatestUnread().data?.total ?? 0
}

function getNotificationLink(notification: AppNotification): string {
  const project = `/projects/${notification.project_id}`
  if (notification.issue_id) return `${project}?tab=issues&issue=${notification.issue_id}`
  return notification.task_id ? `${project}?task=${notification.task_id}` : project
}

/** Go to what a notification is about, and mark it as read. */
export function useOpenNotification() {
  const navigate = useNavigate()
  const { mutate: markRead } = useMarkNotificationRead()
  return useCallback(
    (notification: AppNotification) => {
      if (!notification.read_at) markRead(notification.id)
      navigate(getNotificationLink(notification))
    },
    [markRead, navigate],
  )
}

/** Refresh the page's data when notifications arrive, and pop up mentions and replies. Use this once. */
export function useNotificationPopups() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const openNotification = useOpenNotification()
  const { data } = useLatestUnread()
  const newestSeenId = useRef<number | null>(null)

  useEffect(() => {
    if (!data) return
    const newestId = data.items[0]?.id ?? 0
    const seenId = newestSeenId.current
    newestSeenId.current = Math.max(seenId ?? 0, newestId)
    // Nothing pops up for notifications that were already there when the app opened.
    if (seenId === null || newestId <= seenId) return

    // Show the change behind the popup too, without reloading the page.
    queryClient.invalidateQueries({
      predicate: ({ queryKey }) =>
        CHANGED_DATA.includes(String(queryKey[0])) && queryKey[1] !== 'latest',
    })
    const arrived = data.items.filter(
      (item) => item.id > seenId && POPUP_TYPES.includes(item.type),
    )
    if (arrived.length > MAX_POPUPS) {
      showToast('You have several new mentions and replies', 'info', {
        onClick: () => navigate('/notifications'),
      })
      return
    }
    for (const item of arrived.reverse()) {
      showToast(item.message, 'info', {
        content: <NotificationContent notification={item} />,
        onClick: () => openNotification(item),
      })
    }
  }, [data, navigate, openNotification, queryClient, showToast])
}

export function useNotifications(unreadOnly: boolean, limit: number, offset: number) {
  return useQuery({
    queryKey: ['notifications', 'list', { unreadOnly, limit, offset }],
    queryFn: () =>
      apiRequest<PaginatedResponse<AppNotification>>(
        `/notifications?unread_only=${unreadOnly}&limit=${limit}&offset=${offset}`,
      ),
    placeholderData: keepPreviousData,
  })
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (notificationId: number) =>
      apiRequest<AppNotification>(`/notifications/${notificationId}/read`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () =>
      apiRequest<{ unread: number }>('/notifications/read-all', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })
}
