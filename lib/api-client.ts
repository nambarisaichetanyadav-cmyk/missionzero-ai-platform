export class ApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

interface ErrorPayload {
  ok?: boolean
  error?: string
  message?: string
}

/** Fetches a JSON API route and throws a readable ApiError on any failure. */
export async function apiGet<T>(url: string): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, { cache: 'no-store' })
  } catch {
    throw new ApiError('The server could not be reached. Check your connection and retrying…', 0, 'network')
  }
  const payload = (await response.json().catch(() => null)) as (T & ErrorPayload) | null
  if (!response.ok || !payload || payload.ok === false) {
    throw new ApiError(
      payload?.message || `Request failed (HTTP ${response.status}).`,
      response.status,
      payload?.error,
    )
  }
  return payload as T
}
