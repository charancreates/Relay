const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1'
/** How often live data is checked. Slightly under 5 seconds, so changes show within about 5. */
export const LIVE_REFRESH_MS = 4_500
export const TOKEN_STORAGE_KEY = 'relay_access_token'

export class ApiError extends Error {
  status: number
  detail: string
  code?: string
  requestId?: string
  /** The raw response body, for errors that carry more than a message. */
  data?: unknown

  constructor(
    status: number,
    detail: string,
    code?: string,
    requestId?: string,
    data?: unknown,
  ) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
    this.code = code
    this.requestId = requestId
    this.data = data
  }
}

type UnauthorizedHandler = () => void
let onUnauthorized: UnauthorizedHandler | null = null

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  onUnauthorized = handler
}

function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  skipAuth?: boolean
  responseType?: 'json' | 'blob'
}

function extractErrorInfo(
  data: unknown,
  fallback: string,
): { message: string; code?: string; requestId?: string } {
  if (!data || typeof data !== 'object') return { message: fallback }

  const obj = data as {
    detail?: unknown
    error?: { code?: string; message?: string; request_id?: string }
  }

  if (obj.error?.message) {
    return {
      message: obj.error.message,
      code: obj.error.code,
      requestId: obj.error.request_id,
    }
  }

  if (typeof obj.detail === 'string') return { message: obj.detail }
  if (Array.isArray(obj.detail) && obj.detail.length > 0) {
    const first = obj.detail[0] as { msg?: string; loc?: Array<string | number> }
    if (first?.msg) {
      const field = first.loc ? String(first.loc[first.loc.length - 1]) : ''
      return {
        message: field && field !== 'body' ? `${field}: ${first.msg}` : first.msg,
      }
    }
  }
  return { message: fallback }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    body,
    skipAuth = false,
    responseType = 'json',
    headers: customHeaders,
    ...rest
  } = options
  const headers = new Headers(customHeaders)
  // The browser sets the content type of a form itself, including its boundary.
  const isForm = body instanceof FormData

  if (body !== undefined && !isForm && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  if (!skipAuth) {
    const token = getStoredToken()
    if (token) {
      headers.set('Authorization', `Bearer ${token}`)
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers,
    body: isForm ? body : body !== undefined ? JSON.stringify(body) : undefined,
  })

  if (response.status === 204) {
    return undefined as T
  }

  if (response.ok && responseType === 'blob') {
    return (await response.blob()) as T
  }

  let data: unknown = null
  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    data = await response.json()
  }

  if (!response.ok) {
    if (response.status === 401 && !skipAuth && onUnauthorized) {
      onUnauthorized()
    }
    const info = extractErrorInfo(data, `Request failed (${response.status})`)
    throw new ApiError(
      response.status,
      info.message,
      info.code,
      info.requestId ?? response.headers.get('X-Request-ID') ?? undefined,
      data,
    )
  }

  return data as T
}
