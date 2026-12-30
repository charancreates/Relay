import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import type { UserSummary } from '../types/api'

const MAX_SUGGESTIONS = 5

interface MentionTextareaProps {
  value: string
  onChange: (value: string) => void
  users: UserSummary[]
  label: string
  placeholder?: string
  autoFocus?: boolean
}

/** A text box that suggests people after typing @. */
export function MentionTextarea({
  value,
  onChange,
  users,
  label,
  placeholder,
  autoFocus,
}: MentionTextareaProps) {
  const listId = useId()
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  /** The text typed after @, or null when no mention is being typed. */
  const [query, setQuery] = useState<string | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)

  const suggestions =
    query === null
      ? []
      : users
          .filter((user) => user.full_name.toLowerCase().startsWith(query.toLowerCase()))
          .slice(0, MAX_SUGGESTIONS)

  const handleChange = (text: string, cursor: number) => {
    onChange(text)
    const match = /(?:^|[^\p{L}\p{N}_])@([^@\n]*)$/u.exec(text.slice(0, cursor))
    setQuery(match ? match[1] : null)
    setActiveIndex(0)
  }

  const insertMention = (user: UserSummary) => {
    const input = inputRef.current
    if (!input || query === null) return
    const cursor = input.selectionStart
    const before = `${value.slice(0, cursor - query.length)}${user.full_name} `
    // Update the text at once, so the cursor is in place before the next key press.
    flushSync(() => {
      onChange(before + value.slice(cursor))
      setQuery(null)
    })
    input.setSelectionRange(before.length, before.length)
  }

  const handleKeyDown = (e: KeyboardEvent) => {
    if (suggestions.length === 0) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((activeIndex + step + suggestions.length) % suggestions.length)
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault()
      insertMention(suggestions[activeIndex])
    } else if (e.key === 'Escape') {
      e.stopPropagation() // Close the suggestions, not the panel around them.
      setQuery(null)
    }
  }

  return (
    <div className="relative">
      <textarea
        ref={inputRef}
        rows={3}
        autoFocus={autoFocus}
        // Start typing after any text that is already there.
        onFocus={(e) => autoFocus && e.target.setSelectionRange(value.length, value.length)}
        maxLength={5000}
        value={value}
        onChange={(e) => handleChange(e.target.value, e.target.selectionStart)}
        onKeyDown={handleKeyDown}
        onBlur={() => setQuery(null)}
        placeholder={placeholder}
        aria-label={label}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={suggestions.length > 0}
        aria-controls={listId}
        aria-activedescendant={suggestions.length > 0 ? `${listId}-${activeIndex}` : undefined}
        className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-500 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
      />
      {suggestions.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label="People to mention"
          className="absolute bottom-full left-0 z-10 mb-1 w-64 overflow-hidden rounded-xl border border-stone-200 bg-white py-1 shadow-lg"
        >
          {suggestions.map((user, index) => (
            <li
              key={user.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              // Keep focus in the text box, so the click is not lost to the blur handler.
              onMouseDown={(e) => {
                e.preventDefault()
                insertMention(user)
              }}
              className={`cursor-pointer px-3.5 py-2 text-sm ${
                index === activeIndex ? 'bg-stone-100 text-stone-900' : 'text-stone-700'
              }`}
            >
              {user.full_name}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
