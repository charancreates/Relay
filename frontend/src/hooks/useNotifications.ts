import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { apiRequest } from '../lib/api'
import type { AppNotification, PaginatedResponse } from '../types/api'

const POLL_INTERVAL_MS = 30_000

/** Unread count, refreshed every 30 seconds while the page is open. */
export function useUnreadNotificationCount() {
  const queryClient = useQueryClient()
  const { data } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => apiRequest<{ unread: number }>('/notifications/unread-count'),
    refetchInterval: POLL_INTERVAL_MS,
  })
  const count = data?.unread

  // When polling finds a new notification, refresh an open history page too.
  const previousCount = useRef(count)
  useEffect(() => {
    if (previousCount.current !== undefined && previousCount.current !== count) {
      queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] })
    }
    previousCount.current = count
  }, [count, queryClient])

  return count ?? 0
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
