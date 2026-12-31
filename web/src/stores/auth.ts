import type { SessionUser } from '@perch/shared'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getSession, loginRequest, logoutRequest } from '@/api/auth'
import { ApiError } from '@/api/client'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<SessionUser | null>(null)
  const initialized = ref(false)
  let pendingSession: Promise<void> | null = null

  function clearSession() {
    user.value = null
    initialized.value = true
  }

  async function ensureSession(): Promise<void> {
    if (initialized.value) {
      return
    }
    if (!pendingSession) {
      pendingSession = getSession()
        .then((session) => {
          user.value = session
          initialized.value = true
        })
        .catch((error: unknown) => {
          if (error instanceof ApiError && error.status === 401) {
            clearSession()
            return
          }
          throw error
        })
        .finally(() => {
          pendingSession = null
        })
    }
    await pendingSession
  }

  async function login(email: string, password: string): Promise<void> {
    user.value = await loginRequest(email, password)
    initialized.value = true
  }

  async function logout(): Promise<void> {
    await logoutRequest()
    clearSession()
  }

  return { user, initialized, ensureSession, login, logout, clearSession }
})
