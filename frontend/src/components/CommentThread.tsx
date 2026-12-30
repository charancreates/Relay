import { useState, type FormEvent } from 'react'
import { MessageSquare } from 'lucide-react'
import { useUsers } from '../hooks/useUsers'
import { useAuth } from '../lib/auth'
import { formatRelativeTime, getInitials } from '../lib/format'
import { useToast } from '../lib/toast'
import type { Comment, UserSummary } from '../types/api'
import { MentionTextarea } from './MentionTextarea'

interface CommentThreadProps {
  comments: Comment[] | undefined
  isError: boolean
  isReadOnly: boolean
  isSaving: boolean
  onAdd: (body: string) => Promise<unknown>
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
  const [body, setBody] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!body.trim()) return
    try {
      await onAdd(body.trim())
      setBody('')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add comment', 'error')
    }
  }

  const handleDelete = async (commentId: number) => {
    try {
      await onDelete(commentId)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete comment', 'error')
    }
  }

  return (
    <section>
      <div className="flex items-center gap-2">
        <MessageSquare className="h-4 w-4 text-orange-700" />
        <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">
          Comments{comments && comments.length > 0 ? ` (${comments.length})` : ''}
        </h3>
      </div>

      {isError && <p className="mt-3 text-xs text-rose-700">Could not load comments.</p>}
      {comments?.length === 0 && <p className="mt-3 text-xs text-stone-500">No comments yet.</p>}

      <ul className="mt-3 space-y-4">
        {comments?.map((comment) => (
          <li key={comment.id} className="flex gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-200 text-[10px] font-semibold text-stone-700"
            >
              {getInitials(comment.author?.full_name ?? '')}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-semibold text-stone-900">
                  {comment.author?.full_name ?? 'Removed user'}
                </span>
                <span className="text-[11px] text-stone-500">
                  {formatRelativeTime(comment.created_at)}
                </span>
                {!isReadOnly && (isManagerOrAdmin || comment.author?.id === user?.id) && (
                  <button
                    type="button"
                    onClick={() => handleDelete(comment.id)}
                    className="ml-auto text-[11px] font-semibold text-stone-500 hover:text-rose-700"
                    aria-label={`Delete comment by ${comment.author?.full_name ?? 'removed user'}`}
                  >
                    Delete
                  </button>
                )}
              </div>
              <p className="mt-0.5 text-sm break-words whitespace-pre-wrap text-stone-700">
                <CommentBody body={comment.body} users={users} />
              </p>
            </div>
          </li>
        ))}
      </ul>

      {!isReadOnly && (
        <form onSubmit={handleSubmit} className="mt-4 space-y-2">
          <MentionTextarea
            value={body}
            onChange={setBody}
            users={users}
            label="Add a comment"
            placeholder="Write a comment. Type @ to mention someone."
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!body.trim() || isSaving}
              className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {isSaving ? 'Posting...' : 'Post comment'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
