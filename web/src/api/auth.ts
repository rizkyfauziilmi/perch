import type { LoginInput, SessionUser } from '@perch/shared'
import { apiFetch } from './client'

export function getSession(): Promise<SessionUser> {
  return apiFetch<SessionUser>('/api/auth/me')
}

export function loginRequest(email: string, password: string): Promise<SessionUser> {
  const body: LoginInput = { email, password }
  return apiFetch<SessionUser>('/api/auth/login', {
    method: 'POST',
    body,
  })
}

export function logoutRequest(): Promise<void> {
  return apiFetch<void>('/api/auth/logout', {
    method: 'POST',
    body: {},
  })
}
