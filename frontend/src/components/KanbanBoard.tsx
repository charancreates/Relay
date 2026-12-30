import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  defaultDropAnimationSideEffects,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type DropAnimation,
} from '@dnd-kit/core'
import { AlertCircle, Calendar, Clock, GripVertical, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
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
import { PriorityBadge } from './Badges'

const COLUMN_ACCENTS: Record<TaskStatus, string> = {
  todo: 'bg-stone-400',
  in_progress: 'bg-amber-500',
  done: 'bg-emerald-500',
}

// Prefer pointer position (Notion/Jira feel across tall columns), falling back to box intersection.
const columnCollisionDetection: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args)
  if (pointerHits.length > 0) return pointerHits
  return rectIntersection(args)
}

const dropAnimation: DropAnimation = {
  duration: 210,
  easing: 'cubic-bezier(0.2, 0, 0, 1)',
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: '0.45',
      },
    },
  }),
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
  onQuickAdd?: (status: TaskStatus) => void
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
      className={`group select-none rounded-xl border bg-white p-4 transition-[border-color,box-shadow] duration-150 ${
        isOverlay
          ? 'scale-[1.03] rotate-[1.4deg] cursor-grabbing border-orange-400/90 shadow-[0_18px_40px_-10px_rgba(28,25,23,0.28)] ring-2 ring-orange-600/20'
          : 'cursor-pointer border-stone-200/90 shadow-[0_1px_2px_rgba(28,25,23,0.05)] hover:border-stone-300 hover:shadow-[0_4px_12px_rgba(28,25,23,0.08)]'
      }`}
    >
      {/* Title leads visually so the task name is what the eye hits first */}
      <div className="flex items-start justify-between gap-2">
        <h4 className="min-w-0 flex-1 text-[15px] font-semibold leading-snug text-stone-900">
          {task.title}
        </h4>
        <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
          {canManageTasks && !isOverlay && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onEdit?.(task)
                }}
                className="rounded-md p-1 text-stone-400 transition-opacity hover:bg-stone-100 hover:text-stone-700 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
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
                className="rounded-md p-1 text-stone-400 transition-opacity hover:bg-rose-50 hover:text-rose-600 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                aria-label={`Delete ${task.title}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {canDrag ? (
            <GripVertical className="h-4 w-4 text-stone-300" aria-hidden="true" />
          ) : (
            <Lock
              className="h-3.5 w-3.5 text-stone-400"
              aria-label={
                task.project_is_archived ? 'Project is archived' : 'Assigned to another teammate'
              }
            />
          )}
        </div>
      </div>

      {task.description && (
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-stone-500">
          {task.description}
        </p>
      )}

      {/* Compact metadata pills sit below the title so they never overpower it */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <PriorityBadge priority={task.priority} compact />
        {overdue && (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700">
            <AlertCircle className="h-3 w-3" />
            Overdue
          </span>
        )}
        {dueSoon && !overdue && (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700">
            Due soon
          </span>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-stone-100 pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
              overdue ? 'text-rose-700' : dueSoon ? 'text-amber-700' : 'text-stone-500'
            }`}
          >
            <Calendar className="h-3 w-3 opacity-80" />
            {formatDate(task.due_date)}
          </span>
          {task.estimated_hours !== null && task.estimated_hours !== undefined && (
            <span
              title="Estimated time to complete"
              className="inline-flex items-center gap-1 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600"
            >
              <Clock className="h-2.5 w-2.5 text-stone-400" />
              {formatEstimate(task.estimated_hours)}
            </span>
          )}
        </div>
        {task.assignee ? (
          <span
            title={task.assignee.full_name}
            className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-200/85 text-[10px] font-semibold text-stone-700 ring-1 ring-stone-300/60"
          >
            {getInitials(task.assignee.full_name)}
          </span>
        ) : (
          <span className="text-[11px] text-stone-400 italic">Unassigned</span>
        )}
      </div>
    </div>
  )
}

function DropPlaceholderSlot({ heightHint }: { heightHint: number }) {
  return (
    <div
      style={{ minHeight: Math.max(92, Math.min(heightHint, 180)) }}
      className="animate-slot-expand rounded-xl border-2 border-dashed border-orange-500/65 bg-orange-100/40 transition-all"
      aria-hidden="true"
    />
  )
}

function DraggableTaskCard({
  task,
  canDrag,
  canManageTasks,
  isSettling,
  onSelect,
  onEdit,
  onDelete,
}: {
  task: Task
  canDrag: boolean
  canManageTasks: boolean
  isSettling: boolean
  onSelect: (task: Task) => void
  onEdit: (task: Task) => void
  onDelete: (task: Task) => void
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: task.id,
    data: { task },
    disabled: !canDrag,
  })

  // Keep the in-column slot stationary while DragOverlay renders the lifted card.
  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        className="min-h-[96px] rounded-xl border-2 border-dashed border-stone-300/90 bg-stone-200/50"
        aria-hidden="true"
      />
    )
  }

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`touch-manipulation ${
        canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
      } ${isSettling ? 'animate-card-settle' : ''}`}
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
  isDraggingAny,
  isTargetColumn,
  showDropSlot,
  activeCardHeight,
  settledTaskId,
  onSelect,
  onEdit,
  onDelete,
  onQuickAdd,
}: {
  status: TaskStatus
  tasks: Task[]
  canManageTasks: boolean
  currentUserId: number
  isDraggingAny: boolean
  isTargetColumn: boolean
  showDropSlot: boolean
  activeCardHeight: number
  settledTaskId: number | null
  onSelect: (task: Task) => void
  onEdit: (task: Task) => void
  onDelete: (task: Task) => void
  onQuickAdd?: (status: TaskStatus) => void
}) {
  const { setNodeRef } = useDroppable({ id: status })
  const displayCount = tasks.length + (showDropSlot ? 1 : 0)

  return (
    <section
      ref={setNodeRef}
      className={`flex min-h-[26rem] flex-col rounded-2xl p-3 transition-[background-color,box-shadow] duration-150 ${
        isTargetColumn
          ? 'bg-orange-50/80 ring-2 ring-orange-500/50'
          : 'bg-[#E9E6DE]'
      }`}
    >
      <div className="mb-3 flex items-center justify-between px-1.5 pt-0.5">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${COLUMN_ACCENTS[status]}`} />
          <h3 className="text-[13px] font-semibold text-stone-800">{TASK_STATUS_LABELS[status]}</h3>
          <span className="rounded-full bg-white/85 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-stone-600">
            {displayCount}
          </span>
        </div>
        {canManageTasks && onQuickAdd && (
          <button
            type="button"
            onClick={() => onQuickAdd(status)}
            className="rounded-lg p-1 text-stone-500 transition-colors hover:bg-white/80 hover:text-stone-900"
            aria-label={`Add task to ${TASK_STATUS_LABELS[status]}`}
          >
            <Plus className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2.5">
        {showDropSlot && <DropPlaceholderSlot heightHint={activeCardHeight} />}

        {tasks.map((task) => {
          const canDrag =
            !task.project_is_archived &&
            (canManageTasks || task.assignee_id === currentUserId)
          return (
            <DraggableTaskCard
              key={task.id}
              task={task}
              canDrag={canDrag}
              canManageTasks={canManageTasks}
              isSettling={settledTaskId === task.id}
              onSelect={onSelect}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          )
        })}

        {tasks.length === 0 && !showDropSlot && (
          <div
            className={`flex flex-1 items-center justify-center rounded-xl px-4 py-10 text-center text-xs transition-colors ${
              isDraggingAny
                ? 'border-2 border-dashed border-stone-300 text-stone-500'
                : 'text-stone-400'
            }`}
          >
            {isDraggingAny ? 'Drop task here' : 'No tasks'}
          </div>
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
  const [overStatus, setOverStatus] = useState<TaskStatus | null>(null)
  const [activeCardHeight, setActiveCardHeight] = useState<number>(112)
  const [settledTaskId, setSettledTaskId] = useState<number | null>(null)
  const [shouldAnimateReturn, setShouldAnimateReturn] = useState<boolean>(true)
  const settleTimerRef = useRef<number | null>(null)
  const cardWidthRef = useRef<number>(288)

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current)
      document.body.style.cursor = ''
    }
  }, [])

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 160, tolerance: 8 },
    }),
    useSensor(KeyboardSensor),
  )

  const visibleStatuses = activeStatusFilter ? [activeStatusFilter] : TASK_STATUSES

  const tasksByStatus = useMemo(() => {
    const grouped: Record<TaskStatus, Task[]> = {
      todo: [],
      in_progress: [],
      done: [],
    }
    for (const task of tasks) {
      grouped[task.status].push(task)
    }
    return grouped
  }, [tasks])

  const resetDrag = () => {
    setActiveTask(null)
    setOverStatus(null)
    document.body.style.cursor = ''
  }

  const handleDragStart = (event: DragStartEvent) => {
    const task = tasks.find((t) => t.id === Number(event.active.id)) ?? null
    if (!task) return

    const rect = event.active.rect.current.initial
    if (rect) {
      cardWidthRef.current = Math.round(rect.width)
      setActiveCardHeight(Math.round(rect.height))
    }

    setActiveTask(task)
    setOverStatus(task.status)
    setShouldAnimateReturn(true)
    document.body.style.cursor = 'grabbing'
  }

  const handleDragOver = (event: DragOverEvent) => {
    if (!event.over) {
      setOverStatus(null)
      setShouldAnimateReturn(true)
      return
    }
    const candidate = String(event.over.id) as TaskStatus
    if (TASK_STATUSES.includes(candidate)) {
      setOverStatus(candidate)
      setShouldAnimateReturn(activeTask ? candidate === activeTask.status : true)
    }
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const dragged = activeTask
    const over = event.over
    resetDrag()

    if (!dragged || !over) return

    const targetStatus = String(over.id) as TaskStatus
    if (!TASK_STATUSES.includes(targetStatus)) return
    if (dragged.status === targetStatus) return

    setSettledTaskId(dragged.id)
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current)
    settleTimerRef.current = window.setTimeout(() => setSettledTaskId(null), 240)

    onStatusChange(dragged.id, targetStatus)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={columnCollisionDetection}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={resetDrag}
    >
      <div
        className={`grid grid-cols-1 gap-4 ${
          visibleStatuses.length === 1 ? 'max-w-xl' : 'md:grid-cols-3'
        }`}
      >
        {visibleStatuses.map((status) => {
          const isTarget = Boolean(activeTask && overStatus === status)
          const showDropSlot = Boolean(
            activeTask && overStatus === status && activeTask.status !== status,
          )
          return (
            <KanbanColumn
              key={status}
              status={status}
              tasks={tasksByStatus[status]}
              canManageTasks={canManageTasks}
              currentUserId={currentUserId}
              isDraggingAny={Boolean(activeTask)}
              isTargetColumn={isTarget}
              showDropSlot={showDropSlot}
              activeCardHeight={activeCardHeight}
              settledTaskId={settledTaskId}
              onSelect={onSelect}
              onEdit={onEdit}
              onDelete={onDelete}
              onQuickAdd={onQuickAdd}
            />
          )
        })}
      </div>

      <DragOverlay dropAnimation={shouldAnimateReturn ? dropAnimation : null}>
        {activeTask ? (
          <div style={{ width: cardWidthRef.current }}>
            <TaskCardContent task={activeTask} canDrag canManageTasks={false} isOverlay />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
