import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { apiRequest, LIVE_REFRESH_MS } from '../lib/api'
import type {
  Comment,
  CommentCreatePayload,
  Issue,
  IssueActivity,
  IssueCreatePayload,
  IssueFilters,
  IssueUpdatePayload,
  PaginatedResponse,
} from '../types/api'

// One issue's data sits under ['issue', id], so a change refreshes its history too.
const issueKey = (issueId: number | null) => ['issue', issueId]
const commentsKey = (issueId: number) => ['issue-comments', issueId]

function invalidateIssue(queryClient: QueryClient, issueId: number) {
  queryClient.invalidateQueries({ queryKey: ['issues'] })
  queryClient.invalidateQueries({ queryKey: issueKey(issueId) })
}

export function useIssues(projectId: number, filters: IssueFilters, limit: number, offset: number) {
  return useQuery({
    queryKey: ['issues', projectId, filters, limit, offset],
    queryFn: () => {
      const params = new URLSearchParams({
        project_id: String(projectId),
        limit: String(limit),
        offset: String(offset),
      })
      if (filters.status) params.set('status', filters.status)
      if (filters.severity) params.set('severity', filters.severity)
      if (filters.assignee_id) params.set('assignee_id', String(filters.assignee_id))
      return apiRequest<PaginatedResponse<Issue>>(`/issues?${params.toString()}`)
    },
    placeholderData: keepPreviousData,
  })
}

export function useIssue(issueId: number | null) {
  return useQuery({
    queryKey: issueKey(issueId),
    queryFn: () => apiRequest<Issue>(`/issues/${issueId}`),
    enabled: issueId !== null,
  })
}

export function useIssueActivity(issueId: number) {
  return useQuery({
    queryKey: [...issueKey(issueId), 'activity'],
    queryFn: () => apiRequest<IssueActivity[]>(`/issues/${issueId}/activity`),
  })
}

export function useCreateIssue() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: IssueCreatePayload) =>
      apiRequest<Issue>('/issues', { method: 'POST', body: payload }),
    onSuccess: (issue) => invalidateIssue(queryClient, issue.id),
  })
}

export function useUpdateIssue() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ issueId, payload }: { issueId: number; payload: IssueUpdatePayload }) =>
      apiRequest<Issue>(`/issues/${issueId}`, { method: 'PATCH', body: payload }),
    onSuccess: (issue) => invalidateIssue(queryClient, issue.id),
  })
}

export function useDeleteIssue() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (issueId: number) => apiRequest<void>(`/issues/${issueId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['issues'] })
      // Notifications about it no longer link to an issue.
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })
}

export function useIssueComments(issueId: number) {
  return useQuery({
    queryKey: commentsKey(issueId),
    queryFn: () => apiRequest<Comment[]>(`/issues/${issueId}/comments`),
    refetchInterval: LIVE_REFRESH_MS,
    refetchOnWindowFocus: 'always',
  })
}

export function useAddIssueComment(issueId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CommentCreatePayload) =>
      apiRequest<Comment>(`/issues/${issueId}/comments`, { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: commentsKey(issueId) }),
  })
}

export function useDeleteIssueComment(issueId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (commentId: number) =>
      apiRequest<void>(`/issues/${issueId}/comments/${commentId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: commentsKey(issueId) }),
  })
}
