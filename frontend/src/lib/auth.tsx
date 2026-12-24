import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { apiRequest, setUnauthorizedHandler, TOKEN_STORAGE_KEY } from './api'
import type { LoginPayload, RegisterPayload, TokenResponse, User } from '../types/api'

interface AuthContextValue {
  user: User | null
  token: string | null
  isLoading: boolean
  isAuthenticated: boolean
  isAdmin: boolean
  isManagerOrAdmin: boolean
  login: (payload: LoginPayload) => Promise<User>
  register: (payload: RegisterPayload) => Promise<User>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [token, setToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY)
    } catch {
      return null
    }
  })
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(token))

  // Tracks the token whose user object is already verified (prevents a
  // redundant /auth/me fetch & full-screen spinner flash right after login/register).
  const hydratedTokenRef = useRef<string | null>(null)

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
    } catch {
      // ignore storage errors
    }
    hydratedTokenRef.current = null
    setToken(null)
    setUser(null)
    setIsLoading(false)
    queryClient.clear()
  }, [queryClient])

  useEffect(() => {
    setUnauthorizedHandler(logout)
    return () => setUnauthorizedHandler(null)
  }, [logout])

  useEffect(() => {
    if (!token) {
      hydratedTokenRef.current = null
      setIsLoading(false)
      return
    }

    if (hydratedTokenRef.current === token) {
      setIsLoading(false)
      return
    }

    let cancelled = false
    setIsLoading(true)
    apiRequest<User>('/auth/me')
      .then((me) => {
        if (!cancelled) {
          hydratedTokenRef.current = token
          setUser(me)
        }
      })
      .catch(() => {
        if (!cancelled) logout()
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [token, logout])

  const persistSession = useCallback(
    (data: TokenResponse) => {
      try {
        localStorage.setItem(TOKEN_STORAGE_KEY, data.access_token)
      } catch {
        // ignore storage errors
      }
      queryClient.clear()
      hydratedTokenRef.current = data.access_token
      setToken(data.access_token)
      setUser(data.user)
      setIsLoading(false)
      return data.user
    },
    [queryClient],
  )

  const login = useCallback(
    async (payload: LoginPayload) => {
      const data = await apiRequest<TokenResponse>('/auth/login', {
        method: 'POST',
        body: payload,
        skipAuth: true,
      })
      return persistSession(data)
    },
    [persistSession],
  )

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const data = await apiRequest<TokenResponse>('/auth/register', {
        method: 'POST',
        body: payload,
        skipAuth: true,
      })
      return persistSession(data)
    },
    [persistSession],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isLoading,
      isAuthenticated: Boolean(user && token),
      isAdmin: user?.role === 'admin',
      isManagerOrAdmin: user?.role === 'admin' || user?.role === 'manager',
      login,
      register,
      logout,
    }),
    [user, token, isLoading, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}
