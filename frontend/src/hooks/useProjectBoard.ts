import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../lib/api'
import type { BoardFilters, Task, TaskStatus } from '../types/api'
import { invalidateTaskData } from './useTasks'

export function useProjectBoard(projectId: number, filters: BoardFilters, enabled = true) {
  return useQuery({
    queryKey: ['board', projectId, filters],
    queryFn: () => {
      const params = new URLSearchParams()
      if (filters.priority) params.set('priority', filters.priority)
      if (filters.assignee_id === 'unassigned') params.set('unassigned', 'true')
      else if (filters.assignee_id) params.set('assignee_id', String(filters.assignee_id))
      if (filters.search) params.set('search', filters.search)
      return apiRequest<Task[]>(`/projects/${projectId}/board?${params.toString()}`)
    },
    enabled: enabled && Number.isFinite(projectId) && projectId > 0,
    placeholderData: keepPreviousData,
  })
}

export interface MoveTaskInput {
  taskId: number
  status: TaskStatus
  /** The card to place the task above. Null means the end of the column. */
  beforeTaskId: number | null
}

function moveInList(tasks: Task[], { taskId, status, beforeTaskId }: MoveTaskInput): Task[] {
  const task = tasks.find((t) => t.id === taskId)
  if (!task) return tasks
  const rest = tasks.filter((t) => t.id !== taskId)
  const index = beforeTaskId === null ? -1 : rest.findIndex((t) => t.id === beforeTaskId)
  // Columns are grouped by status, so the end of the list is the end of the column.
  rest.splice(index === -1 ? rest.length : index, 0, { ...task, status })
  return rest
}

export function useMoveTask(projectId: number, onErrorMessage: (message: string) => void) {
  const queryClient = useQueryClient()
  const boardKey = ['board', projectId]

  return useMutation({
    mutationFn: ({ taskId, status, beforeTaskId }: MoveTaskInput) =>
      apiRequest<Task>(`/tasks/${taskId}/move`, {
        method: 'PATCH',
        body: { status, before_task_id: beforeTaskId },
      }),
    onMutate: async (move) => {
      await queryClient.cancelQueries({ queryKey: boardKey })
      const previous = queryClient.getQueriesData<Task[]>({ queryKey: boardKey })
      queryClient.setQueriesData<Task[]>({ queryKey: boardKey }, (tasks) =>
        tasks ? moveInList(tasks, move) : tasks,
      )
      return { previous }
    },
    onError: (error, _move, context) => {
      for (const [key, tasks] of context?.previous ?? []) queryClient.setQueryData(key, tasks)
      onErrorMessage(error.message || 'Could not move the task')
    },
    onSettled: (_data, _error, { taskId }) => invalidateTaskData(queryClient, projectId, taskId),
  })
}
