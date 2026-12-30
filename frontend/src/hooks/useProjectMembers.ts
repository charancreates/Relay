import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../lib/api'
import type { ProjectMember } from '../types/api'

// Nested under ['project', id] so that project and task changes, which can add
// members on the server, refresh this list too.
const membersKey = (projectId: number) => ['project', projectId, 'members']

export function useProjectMembers(projectId: number) {
  return useQuery({
    queryKey: membersKey(projectId),
    queryFn: () => apiRequest<ProjectMember[]>(`/projects/${projectId}/members`),
    enabled: Number.isFinite(projectId) && projectId > 0,
  })
}

export function useAddProjectMember(projectId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: number) =>
      apiRequest<ProjectMember[]>(`/projects/${projectId}/members`, {
        method: 'POST',
        body: { user_id: userId },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: membersKey(projectId) }),
  })
}

export function useRemoveProjectMember(projectId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: number) =>
      apiRequest<void>(`/projects/${projectId}/members/${userId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: membersKey(projectId) }),
  })
}
