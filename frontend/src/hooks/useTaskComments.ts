import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest, LIVE_REFRESH_MS } from '../lib/api'
import type { Comment, CommentCreatePayload } from '../types/api'

const commentsKey = (taskId: number) => ['task-comments', taskId]

export function useTaskComments(taskId: number) {
  return useQuery({
    queryKey: commentsKey(taskId),
    queryFn: () => apiRequest<Comment[]>(`/tasks/${taskId}/comments`),
    refetchInterval: LIVE_REFRESH_MS,
    refetchOnWindowFocus: 'always',
  })
}

export function useAddTaskComment(taskId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CommentCreatePayload) =>
      apiRequest<Comment>(`/tasks/${taskId}/comments`, { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: commentsKey(taskId) }),
  })
}

export function useDeleteTaskComment(taskId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (commentId: number) =>
      apiRequest<void>(`/tasks/${taskId}/comments/${commentId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: commentsKey(taskId) }),
  })
}
