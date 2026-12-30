import { useState, type FormEvent } from 'react'
import { MessageSquare } from 'lucide-react'
import { useUsers } from '../hooks/useUsers'
import { useAuth } from '../lib/auth'
import { formatRelativeTime, getInitials } from '../lib/format'
import { useToast } from '../lib/toast'
import type { Comment, CommentCreatePayload, UserSummary } from '../types/api'
import { MentionTextarea } from './MentionTextarea'

interface CommentThreadProps {
  comments: Comment[] | undefined
  isError: boolean
  isReadOnly: boolean
  isSaving: boolean
  onAdd: (comment: CommentCreatePayload) => Promise<unknown>
  onDelete: (commentId: number) => Promise<unknown>
}

/** Show `@Full Name` in bold when it matches someone in the organization. */
function CommentBody({ body, users }: { body: string; users: UserSummary[] }) {
  if (users.length === 0 || !body.includes('@')) return <>{body}</>
  const names = users
    .map((user) => user.full_name)
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const parts = body.split(new RegExp(`(@(?:${names.join('|')}))(?![\\p{L}\\p{N}_])`, 'iu'))
  // split() with one capture group puts the mentions at the odd positions.
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <strong key={index} className="font-semibold text-orange-800">
        {part}
      </strong>
    ) : (
      part
    ),
  )
}

interface CommentFormProps {
  users: UserSummary[]
  label: string
  placeholder: string
  submitLabel: string
  initialBody?: string
  isSaving: boolean
  onSubmit: (body: string) => Promise<unknown>
  /** Shows a Cancel button, and puts the cursor in the box straight away. */
  onCancel?: () => void
}

function CommentForm({
  users,
  label,
  placeholder,
  submitLabel,
  initialBody = '',
  isSaving,
  onSubmit,
  onCancel,
}: CommentFormProps) {
  const { showToast } = useToast()
  const [body, setBody] = useState(initialBody)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!body.trim()) return
    try {
      await onSubmit(body.trim())
      setBody('')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add comment', 'error')
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !onCancel) return
        e.stopPropagation() // Close the reply box, not the panel around it.
        onCancel()
      }}
      className="mt-3 space-y-2"
    >
      <MentionTextarea
        value={body}
        onChange={setBody}
        users={users}
        label={label}
        placeholder={placeholder}
        autoFocus={onCancel !== undefined}
      />
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={!body.trim() || isSaving}
          className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
        >
          {isSaving ? 'Posting...' : submitLabel}
        </button>
      </div>
    </form>
  )
}

export function CommentThread({
  comments,
  isError,
  isReadOnly,
  isSaving,
  onAdd,
  onDelete,
}: CommentThreadProps) {
  const { user, isManagerOrAdmin } = useAuth()
  const { showToast } = useToast()
  const { data: usersData } = useUsers({ activeOnly: true })
  const users = usersData?.items ?? []
  const [replyingTo, setReplyingTo] = useState<Comment | null>(null)

  const visibleCount = comments?.filter((comment) => !comment.is_deleted).length ?? 0
  const topLevel = comments?.filter((comment) => comment.parent_id === null) ?? []

  const handleDelete = async (commentId: number) => {
    try {
      await onDelete(commentId)
      if (replyingTo?.id === commentId) setReplyingTo(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete comment', 'error')
    }
  }

  const renderComment = (comment: Comment) => {
    if (comment.is_deleted) {
      return <p className="text-sm text-stone-500 italic">This comment was deleted.</p>
    }
    const authorName = comment.author?.full_name ?? 'Removed user'
    return (
      <div className="flex gap-2.5">
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-200 text-[10px] font-semibold text-stone-700"
        >
          {getInitials(comment.author?.full_name ?? '')}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold text-stone-900">{authorName}</span>
            <span className="text-[11px] text-stone-500">
              {formatRelativeTime(comment.created_at)}
            </span>
          </div>
          <p className="mt-0.5 text-sm break-words whitespace-pre-wrap text-stone-700">
            <CommentBody body={comment.body} users={users} />
          </p>
          {!isReadOnly && (
            <div className="mt-1 flex gap-3 text-[11px] font-semibold text-stone-500">
              <button
                type="button"
                onClick={() => setReplyingTo(comment)}
                className="hover:text-stone-900"
                aria-label={`Reply to ${authorName}`}
              >
                Reply
              </button>
              {(isManagerOrAdmin || comment.author?.id === user?.id) && (
                <button
                  type="button"
                  onClick={() => handleDelete(comment.id)}
                  className="hover:text-rose-700"
                  aria-label={`Delete comment by ${authorName}`}
                >
                  Delete
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <section>
      <div className="flex items-center gap-2">
        <MessageSquare className="h-4 w-4 text-orange-700" />
        <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">
          Comments{visibleCount > 0 ? ` (${visibleCount})` : ''}
        </h3>
      </div>

      {isError && <p className="mt-3 text-xs text-rose-700">Could not load comments.</p>}
      {comments?.length === 0 && <p className="mt-3 text-xs text-stone-500">No comments yet.</p>}

      <ul className="mt-3 space-y-4">
        {topLevel.map((comment) => {
          const replies = comments?.filter((reply) => reply.parent_id === comment.id) ?? []
          const isReplyingHere =
            replyingTo !== null &&
            (replyingTo.id === comment.id || replyingTo.parent_id === comment.id)
          // Everyone in a thread is on one level, so name the person when answering a reply.
          const replyAuthor = replyingTo?.parent_id ? replyingTo.author : null
          return (
            <li key={comment.id}>
              {renderComment(comment)}
              {(replies.length > 0 || isReplyingHere) && (
                <div className="mt-3 ml-3.5 border-l-2 border-stone-100 pl-5">
                  <ul className="space-y-3">
                    {replies.map((reply) => (
                      <li key={reply.id}>{renderComment(reply)}</li>
                    ))}
                  </ul>
                  {isReplyingHere && !isReadOnly && (
                    <CommentForm
                      key={replyingTo.id}
                      users={users}
                      label={`Reply to ${replyingTo.author?.full_name ?? 'removed user'}`}
                      placeholder="Write a reply."
                      submitLabel="Post reply"
                      initialBody={replyAuthor ? `@${replyAuthor.full_name} ` : ''}
                      isSaving={isSaving}
                      onSubmit={async (body) => {
                        await onAdd({ body, parent_id: replyingTo.id })
                        setReplyingTo(null)
                      }}
                      onCancel={() => setReplyingTo(null)}
                    />
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {!isReadOnly && (
        <CommentForm
          users={users}
          label="Add a comment"
          placeholder="Write a comment. Type @ to mention someone."
          submitLabel="Post comment"
          isSaving={isSaving}
          onSubmit={(body) => onAdd({ body, parent_id: null })}
        />
      )}
    </section>
  )
}
