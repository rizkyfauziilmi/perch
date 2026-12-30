export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export interface ApiRequestInit extends Omit<RequestInit, 'body'> {
  body?: unknown
}

export async function apiFetch<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const { body, ...fetchInit } = init
  const headers = new Headers(fetchInit.headers)
  let serializedBody: BodyInit | undefined

  if (body !== undefined) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    serializedBody = typeof body === 'string' ? body : JSON.stringify(body)
  }

  const response = await fetch(path, {
    credentials: 'same-origin',
    ...fetchInit,
    body: serializedBody,
    headers,
  })

  if (!response.ok) {
    let message = response.statusText
    try {
      const errorBody = (await response.json()) as { message?: string | string[] }
      if (errorBody.message) {
        message = Array.isArray(errorBody.message)
          ? errorBody.message.join(', ')
          : errorBody.message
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

export function getErrorMessage(error: unknown, fallback = 'Something went wrong'): string {
  return error instanceof ApiError ? error.message : fallback
}
