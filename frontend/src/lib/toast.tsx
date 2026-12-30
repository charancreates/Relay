import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { AlertCircle, Bell, CheckCircle2, X } from 'lucide-react'

type ToastType = 'success' | 'error' | 'info'

interface ToastOptions {
  /** Shown under the message. */
  detail?: string | null
  /** Makes the message a button, and keeps it on screen longer. */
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
      window.setTimeout(() => dismiss(id), options.onClick ? 8000 : 3500)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-sm ${
              toast.type === 'error'
                ? 'border-rose-200 bg-rose-50/95 text-rose-800'
                : toast.type === 'info'
                  ? 'border-stone-200 bg-white text-stone-900'
                  : 'border-emerald-200 bg-emerald-50/95 text-emerald-800'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            ) : toast.type === 'info' ? (
              <Bell className="mt-0.5 h-4 w-4 shrink-0 text-orange-700" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            )}
            {toast.onClick ? (
              <button
                type="button"
                onClick={() => {
                  dismiss(toast.id)
                  toast.onClick?.()
                }}
                className="min-w-0 flex-1 text-left break-words hover:text-orange-700"
              >
                {toast.message}
                {toast.detail && (
                  <span className="mt-1 block font-normal text-stone-600">{toast.detail}</span>
                )}
              </button>
            ) : (
              <span className="flex-1">{toast.message}</span>
            )}
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="rounded p-0.5 opacity-60 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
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
