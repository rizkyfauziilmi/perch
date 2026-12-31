<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import type { DropdownMenuItem } from '@nuxt/ui/components/DropdownMenu.vue'
import type { NavigationMenuItem } from '@nuxt/ui/components/NavigationMenu.vue'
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

const monitorRouteNames = new Set([
  'monitors',
  'monitor-detail',
])

const navItems = computed<NavigationMenuItem[]>(() => [
  {
    label: 'Overview',
    icon: 'i-lucide-layout-dashboard',
    to: { name: 'overview' },
    active: route.name === 'overview',
  },
  {
    label: 'Monitors',
    icon: 'i-lucide-activity',
    to: { name: 'monitors' },
    active: monitorRouteNames.has(String(route.name)),
  },
])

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
  <UDashboardGroup>
    <UDashboardSidebar
      collapsible
      resizable
      :ui="{ footer: 'border-t border-default' }"
    >
      <template #header="{ collapsed }">
        <div v-if="!collapsed" class="flex w-full items-center gap-2">
          <UIcon name="i-lucide-activity" class="size-5 text-primary" />
          <span class="font-semibold text-highlighted">Perch</span>
          <UDashboardSidebarCollapse class="ms-auto" />
        </div>
        <UDashboardSidebarCollapse v-else />
      </template>

      <template #default="{ collapsed }">
        <UNavigationMenu
          :items="navItems"
          :collapsed="collapsed"
          orientation="vertical"
        />
      </template>

      <template #footer="{ collapsed }">
        <UDropdownMenu :items="userMenuItems" :ui="{ content: 'z-[60]' }">
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-user"
            :label="collapsed ? undefined : (auth.user?.email ?? 'Admin')"
            :trailing-icon="collapsed ? undefined : 'i-lucide-chevron-down'"
            :square="collapsed"
            :loading="loggingOut"
            class="w-full"
          />
        </UDropdownMenu>
      </template>
    </UDashboardSidebar>

    <RouterView :key="route.path" />
  </UDashboardGroup>
</template>
