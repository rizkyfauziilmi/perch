import { apiFetch } from './client'

export interface SessionUser {
  email: string
}

export function getSession(): Promise<SessionUser> {
  return apiFetch<SessionUser>('/api/auth/me')
}

export function loginRequest(email: string, password: string): Promise<SessionUser> {
  return apiFetch<SessionUser>('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  })
}

export function logoutRequest(): Promise<void> {
  return apiFetch<void>('/api/auth/logout', {
    method: 'POST',
    body: {},
  })
}
