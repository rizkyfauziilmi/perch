import { computed, ref } from 'vue'

export type ThemePreference = 'auto' | 'light' | 'dark'

// Same key as @vueuse/core's useDark, which Nuxt UI's UColorModeButton uses.
const STORAGE_KEY = 'vueuse-color-scheme'
const preference = ref<ThemePreference>('auto')
let initialized = false
let mediaQuery: MediaQueryList | null = null

function isThemePreference(value: string | null): value is ThemePreference {
  return value === 'auto' || value === 'light' || value === 'dark'
}

function applyTheme(value: ThemePreference) {
  const prefersDark = mediaQuery?.matches ?? false
  const isDark = value === 'dark' || (value === 'auto' && prefersDark)
  document.documentElement.classList.toggle('dark', isDark)
  document.documentElement.classList.toggle('light', !isDark)
}

function initTheme() {
  if (initialized || typeof window === 'undefined') {
    return
  }
  initialized = true

  const stored = window.localStorage.getItem(STORAGE_KEY)
  preference.value = isThemePreference(stored) ? stored : 'auto'

  mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
  mediaQuery.addEventListener('change', () => {
    applyTheme(preference.value)
  })

  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) {
      return
    }
    preference.value = isThemePreference(event.newValue) ? event.newValue : 'auto'
    applyTheme(preference.value)
  })

  applyTheme(preference.value)
}

const isDark = computed(() => {
  if (typeof window === 'undefined') {
    return false
  }
  if (preference.value === 'dark') {
    return true
  }
  if (preference.value === 'light') {
    return false
  }
  return mediaQuery?.matches ?? false
})

export function useTheme() {
  initTheme()

  function setPreference(value: ThemePreference) {
    preference.value = value
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, value)
      applyTheme(value)
    }
  }

  function toggle() {
    setPreference(isDark.value ? 'light' : 'dark')
  }

  return { preference, isDark, setPreference, toggle }
}
