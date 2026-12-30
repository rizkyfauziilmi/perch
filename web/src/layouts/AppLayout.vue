<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import type { DropdownMenuItem } from '@nuxt/ui/components/DropdownMenu.vue'
import { useToast } from '@nuxt/ui/composables'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getErrorMessage } from '@/api/client'
import { useTheme } from '@/composables/useTheme'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const theme = useTheme()
const queryClient = useQueryClient()
const router = useRouter()
const route = useRoute()
const toast = useToast()
const loggingOut = ref(false)

const userMenuItems = computed<DropdownMenuItem[][]>(() => [
  [
    { label: auth.user?.email ?? 'Admin', icon: 'i-lucide-user', disabled: true },
  ],
  [
    {
      label: 'Theme',
      icon: 'i-lucide-sun-moon',
      children: [
        {
          label: 'Light',
          icon: 'i-lucide-sun',
          type: 'checkbox',
          checked: theme.preference.value === 'light',
          onSelect: () => theme.setPreference('light'),
        },
        {
          label: 'Dark',
          icon: 'i-lucide-moon',
          type: 'checkbox',
          checked: theme.preference.value === 'dark',
          onSelect: () => theme.setPreference('dark'),
        },
        {
          label: 'System',
          icon: 'i-lucide-monitor',
          type: 'checkbox',
          checked: theme.preference.value === 'auto',
          onSelect: () => theme.setPreference('auto'),
        },
      ],
    },
  ],
  [
    {
      label: 'Sign out',
      icon: 'i-lucide-log-out',
      onSelect: () => {
        void logout()
      },
    },
  ],
])

async function logout() {
  loggingOut.value = true
  try {
    await auth.logout()
    queryClient.clear()
    toast.add({ title: 'Signed out', color: 'success' })
    await router.replace({ name: 'login' })
  } catch (error) {
    toast.add({
      title: 'Sign out failed',
      description: getErrorMessage(error),
      color: 'error',
    })
  } finally {
    loggingOut.value = false
  }
}
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <UHeader title="Perch" to="/">
      <UButton
        to="/"
        label="Monitors"
        icon="i-lucide-activity"
        color="neutral"
        variant="ghost"
        active-color="primary"
        active-variant="soft"
      />

      <template #right>
        <UDropdownMenu :items="userMenuItems" :ui="{ content: 'z-[60]' }">
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-user"
            trailing-icon="i-lucide-chevron-down"
            :label="auth.user?.email"
          />
        </UDropdownMenu>
      </template>

      <template #body>
        <div class="space-y-2 p-4">
          <UButton
            to="/"
            label="Monitors"
            icon="i-lucide-activity"
            color="neutral"
            variant="ghost"
            block
          />
          <UButton
            label="Sign out"
            icon="i-lucide-log-out"
            color="neutral"
            variant="ghost"
            block
            :loading="loggingOut"
            @click="logout"
          />
        </div>
      </template>
    </UHeader>

    <UMain>
      <UContainer class="py-8">
        <RouterView :key="route.fullPath" />
      </UContainer>
    </UMain>
  </div>
</template>
