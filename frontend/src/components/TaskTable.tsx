import { AlertCircle, Calendar, Clock, Lock, Pencil, Trash2 } from 'lucide-react'
import {
  formatDate,
  formatEstimate,
  getInitials,
  isTaskDueSoon,
  isTaskOverdue,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
} from '../lib/format'
import type { Task, TaskStatus } from '../types/api'
import { PriorityBadge, TaskStatusBadge } from './Badges'

interface TaskTableProps {
  tasks: Task[]
  canManageTasks: boolean
  currentUserId: number
  onStatusChange: (taskId: number, status: TaskStatus) => void
  onSelect: (task: Task) => void
  onEdit: (task: Task) => void
  onDelete: (task: Task) => void
}

export function TaskTable({
  tasks,
  canManageTasks,
  currentUserId,
  onStatusChange,
  onSelect,
  onEdit,
  onDelete,
}: TaskTableProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xs">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-stone-200 text-left text-sm">
          <thead className="bg-stone-50/80 text-xs font-semibold tracking-wider text-stone-500 uppercase">
            <tr>
              <th className="px-5 py-3.5">Task</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5">Priority</th>
              <th className="px-4 py-3.5">Assignee</th>
              <th className="px-4 py-3.5">Est. Time</th>
              <th className="px-4 py-3.5">Due Date</th>
              {canManageTasks && <th className="px-4 py-3.5 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {tasks.map((task) => {
              const canChangeStatus =
                !task.project_is_archived &&
                (canManageTasks || task.assignee_id === currentUserId)
              const overdue = isTaskOverdue(task)
              const dueSoon = isTaskDueSoon(task)
              return (
                <tr
                  key={task.id}
                  onClick={() => onSelect(task)}
                  className="cursor-pointer transition-colors hover:bg-orange-50/45"
                >
                  <td className="max-w-sm px-5 py-3.5">
                    <p className="font-medium text-stone-900">{task.title}</p>
                    {task.description && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-stone-500">
                        {task.description}
                      </p>
                    )}
                  </td>
                  <td
                    className="px-4 py-3.5 whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {canChangeStatus ? (
                      <select
                        aria-label={`Status for ${task.title}`}
                        value={task.status}
                        onChange={(e) => onStatusChange(task.id, e.target.value as TaskStatus)}
                        className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
                      >
                        {TASK_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {TASK_STATUS_LABELS[s]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        <TaskStatusBadge status={task.status} />
                        <Lock
                          className="h-3.5 w-3.5 text-stone-400"
                          aria-label="Only assigned user or manager can change status"
                        />
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <PriorityBadge priority={task.priority} />
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {task.assignee ? (
                      <div className="flex items-center gap-2">
                        <span className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-stone-200/85 text-[10px] font-semibold text-stone-700 ring-1 ring-stone-300/60">
                          {getInitials(task.assignee.full_name)}
                        </span>
                        <span className="text-stone-700">{task.assignee.full_name}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-stone-400 italic">Unassigned</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {task.estimated_hours !== null && task.estimated_hours !== undefined ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-stone-700">
                        <Clock className="h-3.5 w-3.5 text-stone-400" />
                        {formatEstimate(task.estimated_hours)}
                      </span>
                    ) : (
                      <span className="text-xs text-stone-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        overdue ? 'text-rose-600' : dueSoon ? 'text-amber-600' : 'text-stone-600'
                      }`}
                    >
                      {overdue ? (
                        <AlertCircle className="h-3.5 w-3.5" />
                      ) : (
                        <Calendar className="h-3.5 w-3.5 opacity-70" />
                      )}
                      {formatDate(task.due_date)}
                    </span>
                  </td>
                  {canManageTasks && (
                    <td
                      className="px-4 py-3.5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(task)}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-orange-700"
                          aria-label={`Edit ${task.title}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(task)}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label={`Delete ${task.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
