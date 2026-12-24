import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../lib/api'
import type {
  ProjectDetail,
  Task,
  TaskCreatePayload,
  TaskFilters,
  TaskStatus,
  TaskUpdatePayload,
} from '../types/api'

function buildTaskQueryString(filters: TaskFilters): string {
  const params = new URLSearchParams()
  if (filters.project_id) params.set('project_id', String(filters.project_id))
  if (filters.status) params.set('status', filters.status)
  if (filters.assignee_id === 'unassigned') {
    params.set('unassigned', 'true')
  } else if (filters.assignee_id) {
    params.set('assignee_id', String(filters.assignee_id))
  }
  if (filters.search?.trim()) params.set('search', filters.search.trim())
  if (filters.sort_by) params.set('sort_by', filters.sort_by)
  if (filters.sort_order) params.set('sort_order', filters.sort_order)

  const str = params.toString()
  return str ? `?${str}` : ''
}

export function useTasks(filters: TaskFilters) {
  return useQuery({
    queryKey: ['tasks', filters],
    queryFn: () => apiRequest<Task[]>(`/tasks${buildTaskQueryString(filters)}`),
    enabled: filters.project_id === undefined || Number.isFinite(filters.project_id),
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
    },
  })
}

export function useUpdateTask(projectId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ taskId, payload }: { taskId: number; payload: TaskUpdatePayload }) =>
      apiRequest<Task>(`/tasks/${taskId}`, { method: 'PATCH', body: payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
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
    },
  })
}

interface UpdateTaskStatusInput {
  taskId: number
  status: TaskStatus
}

interface OptimisticContext {
  previousTasks: Array<[readonly unknown[], Task[] | undefined]>
  previousProject: ProjectDetail | undefined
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
      // Cancel outgoing refetches so they don't overwrite our optimistic update.
      await queryClient.cancelQueries({ queryKey: ['tasks'] })
      await queryClient.cancelQueries({ queryKey: ['project', projectId] })

      const previousTasks = queryClient.getQueriesData<Task[]>({ queryKey: ['tasks'] })
      const previousProject = queryClient.getQueryData<ProjectDetail>(['project', projectId])

      queryClient.setQueriesData<Task[]>({ queryKey: ['tasks'] }, (old) =>
        old?.map((task) => (task.id === taskId ? { ...task, status } : task)),
      )

      if (previousProject) {
        const nextTasks = previousProject.tasks.map((task) =>
          task.id === taskId ? { ...task, status } : task,
        )
        const nextCounts = { todo: 0, in_progress: 0, done: 0 }
        for (const task of nextTasks) {
          nextCounts[task.status] += 1
        }
        queryClient.setQueryData<ProjectDetail>(['project', projectId], {
          ...previousProject,
          tasks: nextTasks,
          status_counts: nextCounts,
        })
      }

      return { previousTasks, previousProject }
    },
    onError: (err, _variables, context) => {
      // Roll back to snapshot on 403 or network error.
      if (context) {
        for (const [key, data] of context.previousTasks) {
          queryClient.setQueryData(key, data)
        }
        if (context.previousProject) {
          queryClient.setQueryData(['project', projectId], context.previousProject)
        }
      }
      onErrorMessage?.(err.message || 'Could not update task status')
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}
