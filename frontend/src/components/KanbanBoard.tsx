import { useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { AlertCircle, Calendar, GripVertical, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  formatDate,
  getInitials,
  isTaskDueSoon,
  isTaskOverdue,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
} from '../lib/format'
import type { Task, TaskStatus } from '../types/api'
import { PriorityBadge } from './Badges'

const COLUMN_ACCENTS: Record<TaskStatus, string> = {
  todo: 'bg-slate-400',
  in_progress: 'bg-amber-400',
  done: 'bg-emerald-500',
}

interface KanbanBoardProps {
  tasks: Task[]
  canManageTasks: boolean
  currentUserId: number
  activeStatusFilter?: TaskStatus | ''
  onStatusChange: (taskId: number, status: TaskStatus) => void
  onSelect: (task: Task) => void
  onEdit: (task: Task) => void
  onDelete: (task: Task) => void
  onQuickAdd: (status: TaskStatus) => void
}

function TaskCardContent({
  task,
  canDrag,
  canManageTasks,
  onSelect,
  onEdit,
  onDelete,
  isOverlay = false,
}: {
  task: Task
  canDrag: boolean
  canManageTasks: boolean
  onSelect?: (task: Task) => void
  onEdit?: (task: Task) => void
  onDelete?: (task: Task) => void
  isOverlay?: boolean
}) {
  const overdue = isTaskOverdue(task)
  const dueSoon = isTaskDueSoon(task)

  return (
    <div
      onClick={() => {
        if (!isOverlay) onSelect?.(task)
      }}
      className={`group rounded-xl border bg-white p-3.5 transition-all duration-150 ${
        isOverlay
          ? 'scale-[1.02] rotate-1 border-indigo-300 shadow-xl ring-2 ring-indigo-500/20'
          : 'cursor-pointer border-slate-200/80 shadow-xs hover:border-indigo-200 hover:shadow-sm'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <PriorityBadge priority={task.priority} />
          {overdue && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200 ring-inset">
              <AlertCircle className="h-2.5 w-2.5" />
              Overdue
            </span>
          )}
        </div>
        <div className="flex items-center gap-0.5">
          {canManageTasks && !isOverlay && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onEdit?.(task)
                }}
                className="rounded-md p-1 text-slate-400 transition-opacity hover:bg-slate-100 hover:text-indigo-600 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                aria-label={`Edit ${task.title}`}
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onDelete?.(task)
                }}
                className="rounded-md p-1 text-slate-400 transition-opacity hover:bg-rose-50 hover:text-rose-600 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                aria-label={`Delete ${task.title}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {canDrag ? (
            <GripVertical className="h-4 w-4 text-slate-300" aria-hidden="true" />
          ) : (
            <Lock
              className="h-3.5 w-3.5 text-slate-400"
              aria-label="Assigned to another teammate"
            />
          )}
        </div>
      </div>

      <h4 className="mt-2.5 text-sm font-semibold text-slate-900">{task.title}</h4>
      {task.description && (
        <p className="mt-1 line-clamp-2 text-xs text-slate-500">{task.description}</p>
      )}

      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
            overdue ? 'text-rose-600' : dueSoon ? 'text-amber-600' : 'text-slate-500'
          }`}
        >
          <Calendar className="h-3 w-3 opacity-80" />
          {formatDate(task.due_date)}
        </span>
        {task.assignee ? (
          <span
            title={task.assignee.full_name}
            className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-semibold text-indigo-700"
          >
            {getInitials(task.assignee.full_name)}
          </span>
        ) : (
          <span className="text-[11px] text-slate-400 italic">Unassigned</span>
        )}
      </div>
    </div>
  )
}

function DraggableTaskCard({
  task,
  canDrag,
  canManageTasks,
  onSelect,
  onEdit,
  onDelete,
}: {
  task: Task
  canDrag: boolean
  canManageTasks: boolean
  onSelect: (task: Task) => void
  onEdit: (task: Task) => void
  onDelete: (task: Task) => void
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    data: { task },
    disabled: !canDrag,
  })

  const style = {
    transform: CSS.Translate.toString(transform),
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`touch-manipulation ${canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'} ${
        isDragging ? 'opacity-30' : ''
      }`}
    >
      <TaskCardContent
        task={task}
        canDrag={canDrag}
        canManageTasks={canManageTasks}
        onSelect={onSelect}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    </div>
  )
}

function KanbanColumn({
  status,
  tasks,
  canManageTasks,
  currentUserId,
  onSelect,
  onEdit,
  onDelete,
  onQuickAdd,
}: {
  status: TaskStatus
  tasks: Task[]
  canManageTasks: boolean
  currentUserId: number
  onSelect: (task: Task) => void
  onEdit: (task: Task) => void
  onDelete: (task: Task) => void
  onQuickAdd: (status: TaskStatus) => void
}) {
  const { isOver, setNodeRef } = useDroppable({ id: status })

  return (
    <section
      ref={setNodeRef}
      className={`flex min-h-[26rem] flex-col rounded-2xl border p-3.5 transition-all duration-150 ${
        isOver
          ? 'border-indigo-400 bg-indigo-50/70 ring-2 ring-indigo-500/20'
          : 'border-slate-200/80 bg-slate-100/70'
      }`}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${COLUMN_ACCENTS[status]}`} />
          <h3 className="text-sm font-semibold text-slate-800">{TASK_STATUS_LABELS[status]}</h3>
          <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200/80">
            {tasks.length}
          </span>
        </div>
        {canManageTasks && (
          <button
            type="button"
            onClick={() => onQuickAdd(status)}
            className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-indigo-600"
            aria-label={`Add task to ${TASK_STATUS_LABELS[status]}`}
          >
            <Plus className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2.5">
        {tasks.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-300/80 px-4 py-8 text-center text-xs text-slate-400">
            Drop tasks here
          </div>
        ) : (
          tasks.map((task) => {
            const canDrag = canManageTasks || task.assignee_id === currentUserId
            return (
              <DraggableTaskCard
                key={task.id}
                task={task}
                canDrag={canDrag}
                canManageTasks={canManageTasks}
                onSelect={onSelect}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            )
          })
        )}
      </div>
    </section>
  )
}

export function KanbanBoard({
  tasks,
  canManageTasks,
  currentUserId,
  activeStatusFilter = '',
  onStatusChange,
  onSelect,
  onEdit,
  onDelete,
  onQuickAdd,
}: KanbanBoardProps) {
  const [activeTask, setActiveTask] = useState<Task | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 8 },
    }),
    useSensor(KeyboardSensor),
  )

  const visibleStatuses = activeStatusFilter ? [activeStatusFilter] : TASK_STATUSES

  const handleDragStart = (event: DragStartEvent) => {
    const task = tasks.find((t) => t.id === Number(event.active.id)) ?? null
    setActiveTask(task)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTask(null)
    const { active, over } = event
    if (!over) return

    const taskId = Number(active.id)
    const targetStatus = String(over.id) as TaskStatus
    if (!TASK_STATUSES.includes(targetStatus)) return

    const task = tasks.find((t) => t.id === taskId)
    if (!task || task.status === targetStatus) return

    onStatusChange(taskId, targetStatus)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveTask(null)}
    >
      <div
        className={`grid grid-cols-1 gap-4 ${
          visibleStatuses.length === 1 ? 'max-w-xl' : 'md:grid-cols-3'
        }`}
      >
        {visibleStatuses.map((status) => (
          <KanbanColumn
            key={status}
            status={status}
            tasks={tasks.filter((t) => t.status === status)}
            canManageTasks={canManageTasks}
            currentUserId={currentUserId}
            onSelect={onSelect}
            onEdit={onEdit}
            onDelete={onDelete}
            onQuickAdd={onQuickAdd}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
        {activeTask ? (
          <div className="w-72">
            <TaskCardContent task={activeTask} canDrag canManageTasks={false} isOverlay />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
