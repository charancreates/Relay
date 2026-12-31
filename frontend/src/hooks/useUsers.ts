import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../lib/api'
import type {
  PaginatedResponse,
  TeamMember,
  TeamMemberCreatePayload,
  TeamMemberUpdatePayload,
} from '../types/api'

export function useUsers(options?: { activeOnly?: boolean; limit?: number; offset?: number }) {
  const activeOnly = options?.activeOnly ?? false
  const limit = options?.limit ?? 100
  const offset = options?.offset ?? 0

  return useQuery({
    queryKey: ['users', { activeOnly, limit, offset }],
    queryFn: () => {
      const params = new URLSearchParams()
      if (activeOnly) params.set('active_only', 'true')
      params.set('limit', String(limit))
      params.set('offset', String(offset))
      return apiRequest<PaginatedResponse<TeamMember>>(`/users?${params.toString()}`)
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  })
}

export function useCreateTeamMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: TeamMemberCreatePayload) =>
      apiRequest<TeamMember>('/users', { method: 'POST', body: payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export function useUpdateTeamMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ memberId, payload }: { memberId: number; payload: TeamMemberUpdatePayload }) =>
      apiRequest<TeamMember>(`/users/${memberId}`, { method: 'PATCH', body: payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      queryClient.invalidateQueries({ queryKey: ['project'] })
    },
  })
}

export function useResetPassword() {
  return useMutation({
    mutationFn: ({ memberId, password }: { memberId: number; password: string }) =>
      apiRequest<void>(`/users/${memberId}/password`, { method: 'POST', body: { password } }),
  })
}

export function useDeleteTeamMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (memberId: number) =>
      apiRequest<void>(`/users/${memberId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      queryClient.invalidateQueries({ queryKey: ['project'] })
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      queryClient.invalidateQueries({ queryKey: ['board'] })
    },
  })
}
