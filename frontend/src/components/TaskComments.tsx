import {
  useAddTaskComment,
  useDeleteTaskComment,
  useTaskComments,
} from '../hooks/useTaskComments'
import { CommentThread } from './CommentThread'

export function TaskComments({ taskId, isReadOnly }: { taskId: number; isReadOnly: boolean }) {
  const { data, isError } = useTaskComments(taskId)
  const addComment = useAddTaskComment(taskId)
  const deleteComment = useDeleteTaskComment(taskId)

  return (
    <CommentThread
      comments={data}
      isError={isError}
      isReadOnly={isReadOnly}
      isSaving={addComment.isPending}
      onAdd={addComment.mutateAsync}
      onDelete={deleteComment.mutateAsync}
    />
  )
}
