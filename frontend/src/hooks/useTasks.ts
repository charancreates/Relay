import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../lib/api'
import type {
  PaginatedResponse,
  Project,
  Task,
  TaskActivity,
  TaskCreatePayload,
  TaskFilters,
  TaskStatus,
  TaskUpdatePayload,
} from '../types/api'

function buildTaskQueryString(filters: TaskFilters): string {
  const params = new URLSearchParams()
  if (filters.project_id) params.set('project_id', String(filters.project_id))
  if (filters.status) params.set('status', filters.status)
  if (filters.priority) params.set('priority', filters.priority)
  if (filters.assignee_id === 'unassigned') {
    params.set('unassigned', 'true')
  } else if (filters.assignee_id) {
    params.set('assignee_id', String(filters.assignee_id))
  }
  if (filters.search?.trim()) params.set('search', filters.search.trim())
  if (filters.sort_by) params.set('sort_by', filters.sort_by)
  if (filters.sort_order) params.set('sort_order', filters.sort_order)
  if (filters.limit) params.set('limit', String(filters.limit))
  if (filters.offset !== undefined) params.set('offset', String(filters.offset))

  const str = params.toString()
  return str ? `?${str}` : ''
}

export function useTasks(filters: TaskFilters) {
  return useQuery({
    queryKey: ['tasks', filters],
    queryFn: () =>
      apiRequest<PaginatedResponse<Task>>(`/tasks${buildTaskQueryString(filters)}`),
    enabled: filters.project_id === undefined || Number.isFinite(filters.project_id),
    placeholderData: keepPreviousData,
  })
}

export function useTaskActivity(taskId: number | null) {
  return useQuery({
    queryKey: ['task-activity', taskId],
    queryFn: () => apiRequest<TaskActivity[]>(`/tasks/${taskId}/activity`),
    enabled: taskId !== null && Number.isFinite(taskId),
  })
}

export function useCreateTask(projectId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: TaskCreatePayload) =>
      apiRequest<Task>('/tasks', { method: 'POST', body: payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['workload'] })
    },
  })
}

export function useUpdateTask(projectId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ taskId, payload }: { taskId: number; payload: TaskUpdatePayload }) =>
      apiRequest<Task>(`/tasks/${taskId}`, { method: 'PATCH', body: payload }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      queryClient.invalidateQueries({ queryKey: ['task-activity', variables.taskId] })
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['workload'] })
    },
  })
}

export function useDeleteTask(projectId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (taskId: number) => apiRequest<void>(`/tasks/${taskId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['workload'] })
    },
  })
}

interface UpdateTaskStatusInput {
  taskId: number
  status: TaskStatus
}

interface OptimisticContext {
  previousTasks: Array<[readonly unknown[], PaginatedResponse<Task> | undefined]>
  previousProject: Project | undefined
}

export function useUpdateTaskStatus(projectId: number, onErrorMessage?: (msg: string) => void) {
  const queryClient = useQueryClient()

  return useMutation<Task, Error, UpdateTaskStatusInput, OptimisticContext>({
    mutationFn: ({ taskId, status }) =>
      apiRequest<Task>(`/tasks/${taskId}/status`, {
        method: 'PATCH',
        body: { status },
      }),
    onMutate: async ({ taskId, status }) => {
      await queryClient.cancelQueries({ queryKey: ['tasks'] })
      await queryClient.cancelQueries({ queryKey: ['project', projectId] })

      const previousTasks = queryClient.getQueriesData<PaginatedResponse<Task>>({
        queryKey: ['tasks'],
      })
      const previousProject = queryClient.getQueryData<Project>(['project', projectId])

      let oldStatus: TaskStatus | null = null

      // Only update queries scoped to this project, and drop tasks that no longer
      // match an active status filter to avoid ghost cards snapping away later.
      for (const [key, data] of previousTasks) {
        if (!data) continue
        const filters = (key[1] ?? {}) as TaskFilters
        if (filters.project_id !== undefined && filters.project_id !== projectId) continue

        const existing = data.items.find((t) => t.id === taskId)
        if (!existing) continue
        oldStatus = existing.status

        if (filters.status && filters.status !== status) {
          queryClient.setQueryData<PaginatedResponse<Task>>(key, {
            ...data,
            items: data.items.filter((t) => t.id !== taskId),
            total: Math.max(0, data.total - 1),
          })
        } else {
          queryClient.setQueryData<PaginatedResponse<Task>>(key, {
            ...data,
            items: data.items.map((t) => (t.id === taskId ? { ...t, status } : t)),
          })
        }
      }

      if (previousProject && oldStatus && oldStatus !== status) {
        const nextCounts = { ...previousProject.status_counts }
        nextCounts[oldStatus] = Math.max(0, (nextCounts[oldStatus] ?? 0) - 1)
        nextCounts[status] = (nextCounts[status] ?? 0) + 1
        queryClient.setQueryData<Project>(['project', projectId], {
          ...previousProject,
          status_counts: nextCounts,
        })
      }

      return { previousTasks, previousProject }
    },
    onSuccess: (updatedTask) => {
      // Quietly reconcile the authoritative server task directly into cached lists
      // so Kanban drops never trigger a loading flash or re-layout jump.
      const taskQueries = queryClient.getQueriesData<PaginatedResponse<Task>>({
        queryKey: ['tasks'],
      })
      for (const [key, data] of taskQueries) {
        if (!data) continue
        const filters = (key[1] ?? {}) as TaskFilters
        if (filters.project_id !== undefined && filters.project_id !== projectId) continue

        const exists = data.items.some((t) => t.id === updatedTask.id)
        if (!exists) continue

        if (filters.status && filters.status !== updatedTask.status) {
          queryClient.setQueryData<PaginatedResponse<Task>>(key, {
            ...data,
            items: data.items.filter((t) => t.id !== updatedTask.id),
            total: Math.max(0, data.total - 1),
          })
        } else {
          queryClient.setQueryData<PaginatedResponse<Task>>(key, {
            ...data,
            items: data.items.map((t) => (t.id === updatedTask.id ? updatedTask : t)),
          })
        }
      }

      queryClient.invalidateQueries({ queryKey: ['task-activity', updatedTask.id] })
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['workload'] })
    },
    onError: (err, _variables, context) => {
      if (context) {
        for (const [key, data] of context.previousTasks) {
          queryClient.setQueryData(key, data)
        }
        if (context.previousProject) {
          queryClient.setQueryData(['project', projectId], context.previousProject)
        }
      }
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      onErrorMessage?.(err.message || 'Could not update task status')
    },
  })
}
