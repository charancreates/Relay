import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../lib/api'
import type {
  PaginatedResponse,
  Project,
  ProjectCreatePayload,
  ProjectStatus,
  ProjectUpdatePayload,
} from '../types/api'

export function useProjects(
  statusFilter: ProjectStatus | '' = '',
  limit = 50,
  offset = 0,
) {
  return useQuery({
    queryKey: ['projects', { status: statusFilter, limit, offset }],
    queryFn: () => {
      const params = new URLSearchParams()
      if (statusFilter) params.set('status', statusFilter)
      params.set('limit', String(limit))
      params.set('offset', String(offset))
      return apiRequest<PaginatedResponse<Project>>(`/projects?${params.toString()}`)
    },
    placeholderData: keepPreviousData,
  })
}

export function useProjectDetail(projectId: number) {
  return useQuery({
    queryKey: ['project', projectId],
    queryFn: () => apiRequest<Project>(`/projects/${projectId}`),
    enabled: Number.isFinite(projectId) && projectId > 0,
  })
}

export function useCreateProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: ProjectCreatePayload) =>
      apiRequest<Project>('/projects', { method: 'POST', body: payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export function useUpdateProject(projectId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: ProjectUpdatePayload) =>
      apiRequest<Project>(`/projects/${projectId}`, { method: 'PATCH', body: payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export function useDeleteProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (projectId: number) =>
      apiRequest<void>(`/projects/${projectId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}
