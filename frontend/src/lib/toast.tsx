import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { AlertCircle, Bell, CheckCircle2, X, type LucideIcon } from 'lucide-react'

type ToastType = 'success' | 'error' | 'info'

interface ToastOptions {
  /** Shown instead of the icon and message. */
  content?: ReactNode
  /** Makes the toast a button, and keeps it on screen longer. */
  onClick?: () => void
}

interface ToastItem extends ToastOptions {
  id: number
  type: ToastType
  message: string
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType, options?: ToastOptions) => void
}

const TYPE_STYLES: Record<ToastType, { Icon: LucideIcon; icon: string; bar: string }> = {
  success: { Icon: CheckCircle2, icon: 'text-emerald-700', bar: 'bg-emerald-600' },
  error: { Icon: AlertCircle, icon: 'text-rose-700', bar: 'bg-rose-600' },
  info: { Icon: Bell, icon: 'text-orange-700', bar: 'bg-orange-600' },
}

const ToastContext = createContext<ToastContextValue | null>(null)
let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    (message: string, type: ToastType = 'success', options: ToastOptions = {}) => {
      const id = nextId++
      setToasts((prev) => [...prev, { id, type, message, ...options }])
    },
    [],
  )

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {/* At the top, clear of the comment boxes and buttons at the bottom of panels. */}
      <div
        className="pointer-events-none fixed inset-x-4 top-4 z-50 flex flex-col items-center gap-2.5"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const { Icon, icon, bar } = TYPE_STYLES[toast.type]
          const body = toast.content ?? (
            <span className="flex items-start gap-2.5 text-sm font-medium text-stone-900">
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${icon}`} aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words">{toast.message}</span>
            </span>
          )
          return (
            <div
              key={toast.id}
              className={`toast pointer-events-auto relative flex w-full items-start gap-2 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl ${
                toast.content ? 'max-w-md' : 'max-w-sm'
              }`}
            >
              {toast.onClick ? (
                <button
                  type="button"
                  onClick={() => {
                    dismiss(toast.id)
                    toast.onClick?.()
                  }}
                  className="min-w-0 flex-1 rounded-2xl py-3.5 pr-10 pl-4 text-left hover:bg-stone-50"
                >
                  {body}
                </button>
              ) : (
                <div className="min-w-0 flex-1 py-3.5 pr-10 pl-4">{body}</div>
              )}
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="absolute top-2.5 right-2.5 rounded-lg p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
              {/* The bar is the timer: the toast closes when it runs out, and hovering pauses it. */}
              <span
                aria-hidden="true"
                className={`toast-timer absolute bottom-0 left-0 h-0.5 w-full ${bar}`}
                style={{ animationDuration: toast.onClick ? '8s' : '3.5s' }}
                onAnimationEnd={() => dismiss(toast.id)}
              />
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider')
  }
  return ctx
}
