<script setup lang="ts">
import type { RadioGroupItem } from '@nuxt/ui'
import { computed } from 'vue'
import { useTheme, type ThemePreference } from '@/composables/useTheme'

const theme = useTheme()

const themeItems: RadioGroupItem[] = [
  {
    label: 'System',
    value: 'auto',
    icon: 'i-lucide-monitor',
    description: 'Follows your device appearance.',
  },
  {
    label: 'Light',
    value: 'light',
    icon: 'i-lucide-sun',
    description: 'Always uses the light theme.',
  },
  {
    label: 'Dark',
    value: 'dark',
    icon: 'i-lucide-moon',
    description: 'Always uses the dark theme.',
  },
]

const themePreference = computed<ThemePreference>({
  get: () => theme.preference.value,
  set: (value) => theme.setPreference(value),
})
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <UDashboardNavbar title="Settings" />
    </template>

    <template #body>
      <div class="max-w-2xl space-y-6">
        <p class="text-sm text-muted">
          Configure how the interface looks on this browser.
        </p>

        <UCard>
          <template #header>
            <div>
              <h2 class="font-semibold text-highlighted">Appearance</h2>
              <p class="mt-1 text-sm text-muted">
                Choose how Perch looks on this browser. Changes apply immediately.
              </p>
            </div>
          </template>

          <URadioGroup
            v-model="themePreference"
            :items="themeItems"
            variant="card"
          />
        </UCard>
      </div>
    </template>
  </UDashboardPanel>
</template>
