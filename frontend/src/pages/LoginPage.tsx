import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Layers, Loader2 } from 'lucide-react'
import { ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Organization } from '../types/api'

const SHOW_DEMO_ACCOUNTS = import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS !== 'false'

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@relay.dev', password: 'Admin123!' },
  { label: 'Manager', email: 'manager@relay.dev', password: 'Manager123!' },
  { label: 'Employee', email: 'alice@relay.dev', password: 'Employee123!' },
]

/** The organizations to choose from, when the email and password work in several. */
function getOrganizationChoices(err: unknown): Organization[] | null {
  if (!(err instanceof ApiError) || err.code !== 'organization_required') return null
  const body = err.data as { detail?: { organizations?: Organization[] } } | null
  return body?.detail?.organizations ?? null
}

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [organizations, setOrganizations] = useState<Organization[] | null>(null)

  const signIn = async (organizationId?: number) => {
    setError(null)
    setSubmitting(true)
    try {
      await login({ email: email.trim(), password, organization_id: organizationId })
      navigate(from, { replace: true })
    } catch (err) {
      const choices = getOrganizationChoices(err)
      if (choices) {
        setOrganizations(choices)
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void signIn()
  }

  return (
    <div className="flex min-h-screen items-center justify-center auth-backdrop px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-[0_8px_20px_-4px_rgba(194,65,12,0.45)]">
            <Layers className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-stone-900">Sign in to Relay</h1>
          <p className="mt-1 text-sm text-stone-500">
            Track projects, collaborate on tasks, and ship faster.
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200/80 bg-white p-7 shadow-sm">
          {organizations ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-stone-900">Choose an organization</h2>
                <p className="mt-1 text-sm text-stone-500">
                  {email.trim()} has an account in each of these.
                </p>
              </div>
              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                  {error}
                </div>
              )}
              <div className="space-y-2">
                {organizations.map((org) => (
                  <button
                    key={org.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => void signIn(org.id)}
                    className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-left transition-colors hover:border-orange-200 hover:bg-orange-50 disabled:opacity-60"
                  >
                    <span className="block text-sm font-medium text-stone-900">{org.name}</span>
                    <span className="block text-xs text-stone-500">{org.slug}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setOrganizations(null)
                  setError(null)
                }}
                className="text-sm font-semibold text-orange-700 hover:text-orange-800 disabled:opacity-60"
              >
                Use a different account
              </button>
            </div>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                    {error}
                  </div>
                )}

                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-stone-700">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@relay.dev"
                    className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-sm font-medium text-stone-700">
                    Password
                  </label>
                  <input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? 'Signing in...' : 'Sign in'}
                </button>
              </form>

              {SHOW_DEMO_ACCOUNTS && (
                <div className="mt-6 border-t border-stone-100 pt-5">
                  <p className="mb-2.5 text-center text-xs font-medium text-stone-500">
                    Quick-fill seeded local accounts
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {DEMO_ACCOUNTS.map((acct) => (
                      <button
                        key={acct.email}
                        type="button"
                        onClick={() => {
                          setEmail(acct.email)
                          setPassword(acct.password)
                          setError(null)
                        }}
                        className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-orange-200 hover:bg-orange-50 hover:text-orange-800"
                      >
                        {acct.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <p className="mt-6 text-center text-sm text-stone-600">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-orange-700 hover:text-orange-800">
            Create one
          </Link>
        </p>
      </div>
    </div>
  )
}
