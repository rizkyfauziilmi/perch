<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui/components/DropdownMenu.vue'
import type { TableColumn } from '@nuxt/ui/components/Table.vue'
import { useToast } from '@nuxt/ui/composables'
import { computed, ref } from 'vue'
import { getErrorMessage } from '@/api/client'
import type { Monitor } from '@/api/monitors'
import { useDeleteMonitor, useMonitors } from '@/queries/monitors'
import { formatLatency, formatUptime } from '@/utils/format'

const columns: TableColumn<Monitor>[] = [
  { accessorKey: 'name', header: 'Monitor' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'lastLatencyMs', header: 'Last latency' },
  { accessorKey: 'uptime24h', header: '24h uptime' },
  { accessorKey: 'uptime7d', header: '7d uptime' },
  { id: 'actions', header: '' },
]

const toast = useToast()
const {
  data,
  isPending,
  isError,
  isFetching,
  error,
  refetch,
} = useMonitors()
const { mutateAsync: deleteMonitor, isPending: isDeleting } = useDeleteMonitor()

const monitors = computed(() => data.value ?? [])
const createOpen = ref(false)
const deleteTarget = ref<Monitor | null>(null)
const deleteOpen = ref(false)

function askDelete(monitor: Monitor) {
  deleteTarget.value = monitor
  deleteOpen.value = true
}

function actionItems(monitor: Monitor): DropdownMenuItem[][] {
  return [
    [
      {
        label: 'Edit',
        icon: 'i-lucide-pencil',
        to: { name: 'monitor-edit', params: { id: monitor.id } },
      },
      {
        label: 'Delete',
        icon: 'i-lucide-trash-2',
        color: 'error',
        onSelect: () => {
          askDelete(monitor)
        },
      },
    ],
  ]
}

async function confirmDelete() {
  const target = deleteTarget.value
  if (!target) {
    return
  }
  try {
    await deleteMonitor(target.id)
    deleteOpen.value = false
    toast.add({ title: 'Monitor deleted', description: target.name, color: 'success' })
  } catch (error) {
    toast.add({
      title: 'Could not delete monitor',
      description: getErrorMessage(error),
      color: 'error',
    })
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold text-highlighted">Monitors</h1>
        <p class="mt-1 text-sm text-muted">
          HTTP and HTTPS endpoints, checked every 60 seconds. Status refreshes every 30 seconds.
        </p>
      </div>
      <UButton
        label="Add monitor"
        icon="i-lucide-plus"
        @click="createOpen = true"
      />
    </div>

    <UCard v-if="isPending">
      <div class="space-y-4">
        <USkeleton class="h-6 w-48" />
        <USkeleton v-for="row in 4" :key="row" class="h-12 w-full" />
      </div>
    </UCard>

    <div v-else-if="isError" class="space-y-3">
      <UAlert
        color="error"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        title="Could not load monitors"
        :description="getErrorMessage(error)"
      />
      <UButton
        label="Retry"
        icon="i-lucide-refresh-cw"
        color="neutral"
        variant="outline"
        :loading="isFetching"
        @click="() => { void refetch() }"
      />
    </div>

    <UEmpty
      v-else-if="monitors.length === 0"
      icon="i-lucide-activity"
      title="No monitors yet"
      description="Add your first HTTP or HTTPS endpoint to start tracking its uptime."
    >
      <template #actions>
        <UButton label="Add monitor" icon="i-lucide-plus" @click="createOpen = true" />
      </template>
    </UEmpty>

    <UCard v-else :ui="{ body: 'p-0 sm:p-0' }">
      <UTable :data="monitors" :columns="columns">
        <template #name-cell="{ row }">
          <div class="space-y-0.5">
            <div class="flex items-center gap-2">
              <UButton
                :to="{ name: 'monitor-detail', params: { id: row.original.id } }"
                :label="row.original.name"
                color="neutral"
                variant="link"
                class="p-0 font-medium"
              />
              <UBadge
                v-if="!row.original.enabled"
                label="Disabled"
                color="neutral"
                variant="outline"
                size="sm"
              />
            </div>
            <p class="max-w-64 truncate text-xs text-muted">{{ row.original.url }}</p>
          </div>
        </template>

        <template #status-cell="{ row }">
          <MonitorStatusBadge :status="row.original.status" />
        </template>

        <template #lastLatencyMs-cell="{ row }">
          {{ formatLatency(row.original.lastLatencyMs) }}
        </template>

        <template #uptime24h-cell="{ row }">
          {{ formatUptime(row.original.uptime24h) }}
        </template>

        <template #uptime7d-cell="{ row }">
          {{ formatUptime(row.original.uptime7d) }}
        </template>

        <template #actions-cell="{ row }">
          <div class="flex justify-end">
            <UDropdownMenu :items="actionItems(row.original)" :ui="{ content: 'z-[60]' }">
              <UButton
                icon="i-lucide-ellipsis"
                color="neutral"
                variant="ghost"
                aria-label="Monitor actions"
              />
            </UDropdownMenu>
          </div>
        </template>
      </UTable>
    </UCard>

    <MonitorCreateModal v-model:open="createOpen" />

    <UModal
      v-model:open="deleteOpen"
      title="Delete monitor"
      :description="deleteTarget ? `Delete “${deleteTarget.name}”?` : undefined"
    >
      <template #body>
        <p class="text-sm text-muted">
          This permanently deletes the monitor and all of its check history. This action cannot be
          undone.
        </p>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            label="Cancel"
            color="neutral"
            variant="outline"
            :disabled="isDeleting"
            @click="deleteOpen = false"
          />
          <UButton
            label="Delete"
            color="error"
            :loading="isDeleting"
            @click="confirmDelete"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
