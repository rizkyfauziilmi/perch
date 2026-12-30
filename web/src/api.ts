export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

type ApiInit = RequestInit & { redirectOnUnauthorized?: boolean }

export async function apiFetch<T>(path: string, init: ApiInit = {}): Promise<T> {
  const { redirectOnUnauthorized = true, ...fetchInit } = init
  const headers = new Headers(fetchInit.headers)
  if (fetchInit.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(path, {
    credentials: 'same-origin',
    ...fetchInit,
    headers,
  })

  if (response.status === 401 && redirectOnUnauthorized) {
    if (window.location.pathname !== '/login') {
      window.location.assign('/login')
    }
  }

  if (!response.ok) {
    let message = response.statusText
    try {
      const body = (await response.json()) as { message?: string | string[] }
      if (body.message) {
        message = Array.isArray(body.message) ? body.message.join(', ') : body.message
      }
    } catch {
      // non-JSON error body, keep status text
    }
    throw new ApiError(response.status, message)
  }

  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}
