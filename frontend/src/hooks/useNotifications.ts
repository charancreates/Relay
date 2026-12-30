import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiRequest } from '../lib/api'
import { useToast } from '../lib/toast'
import type { AppNotification, PaginatedResponse } from '../types/api'

// Slightly under 5 seconds, so a new notification shows within about 5.
const POLL_INTERVAL_MS = 4_500
const MAX_POPUPS = 3

/** The newest unread notifications and the unread total, checked again and again. */
function useLatestUnread() {
  return useQuery({
    queryKey: ['notifications', 'latest'],
    queryFn: () =>
      apiRequest<PaginatedResponse<AppNotification>>(
        `/notifications?unread_only=true&limit=${MAX_POPUPS + 1}`,
      ),
    refetchInterval: POLL_INTERVAL_MS,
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

/** Show a popup for each notification that arrives while the app is open. Use this once. */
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

    queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] })
    const arrived = data.items.filter((item) => item.id > seenId)
    if (arrived.length > MAX_POPUPS) {
      showToast('You have several new notifications', 'info', {
        onClick: () => navigate('/notifications'),
      })
      return
    }
    for (const item of arrived.reverse()) {
      showToast(item.message, 'info', {
        detail: item.excerpt,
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
