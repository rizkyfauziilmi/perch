<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui/components/Table.vue'
import { useToast } from '@nuxt/ui/composables'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ApiError, getErrorMessage } from '@/api/client'
import type { Check } from '@/api/monitors'
import { useDeleteMonitor, useMonitor } from '@/queries/monitors'
import {
  formatDateTime,
  formatDuration,
  formatLatency,
  formatUptime,
} from '@/utils/format'

const props = defineProps<{ id: number }>()

const checkColumns: TableColumn<Check>[] = [
  { accessorKey: 'checkedAt', header: 'Checked' },
  { accessorKey: 'ok', header: 'Result' },
  { accessorKey: 'statusCode', header: 'Status' },
  { accessorKey: 'latencyMs', header: 'Latency' },
  { accessorKey: 'error', header: 'Error' },
]

const router = useRouter()
const toast = useToast()

const {
  data: monitor,
  isPending,
  isError,
  isFetching,
  error,
  refetch,
} = useMonitor(() => props.id)

const { mutateAsync: deleteMonitor, isPending: isDeleting } = useDeleteMonitor()
const deleteOpen = ref(false)

const isNotFound = computed(
  () => isError.value && error.value instanceof ApiError && error.value.status === 404,
)
const lastError = computed(
  () => monitor.value?.checks.find((check) => !check.ok && check.error)?.error ?? null,
)
const downDescription = computed(() => {
  const current = monitor.value
  if (!current || current.status !== 'down') {
    return ''
  }
  const since = current.downSince
    ? `Down since ${formatDateTime(current.downSince)} (${formatDuration(current.downSince)}).`
    : 'This monitor is down.'
  return lastError.value ? `${since} Last error: ${lastError.value}` : since
})

async function confirmDelete() {
  try {
    await deleteMonitor(props.id)
    deleteOpen.value = false
    toast.add({ title: 'Monitor deleted', color: 'success' })
    await router.replace({ name: 'monitors' })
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
    <UButton
      to="/"
      label="Monitors"
      icon="i-lucide-arrow-left"
      color="neutral"
      variant="ghost"
      class="-ml-2"
    />

    <UCard v-if="isPending">
      <div class="space-y-4">
        <USkeleton class="h-7 w-56" />
        <USkeleton class="h-4 w-80" />
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <USkeleton v-for="card in 4" :key="card" class="h-24 w-full" />
        </div>
        <USkeleton class="h-48 w-full" />
      </div>
    </UCard>

    <div v-else-if="isNotFound" class="space-y-3">
      <UAlert
        color="warning"
        variant="subtle"
        icon="i-lucide-search-x"
        title="Monitor not found"
        description="This monitor may have been deleted."
      />
      <UButton to="/" label="Back to monitors" color="neutral" variant="outline" />
    </div>

    <div v-else-if="isError" class="space-y-3">
      <UAlert
        color="error"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        title="Could not load monitor"
        :description="getErrorMessage(error)"
      />
      <div class="flex gap-2">
        <UButton
          label="Retry"
          icon="i-lucide-refresh-cw"
          color="neutral"
          variant="outline"
          :loading="isFetching"
          @click="() => { void refetch() }"
        />
        <UButton to="/" label="Back to monitors" color="neutral" variant="ghost" />
      </div>
    </div>

    <template v-else-if="monitor">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0 space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-2xl font-semibold text-highlighted">{{ monitor.name }}</h1>
            <MonitorStatusBadge :status="monitor.status" />
            <UBadge
              v-if="!monitor.enabled"
              label="Disabled"
              color="neutral"
              variant="outline"
              size="sm"
            />
          </div>
          <ULink
            :to="monitor.url"
            target="_blank"
            rel="noopener noreferrer"
            class="block break-all text-sm text-muted hover:text-primary"
          >
            {{ monitor.url }}
          </ULink>
        </div>

        <div class="flex gap-2">
          <UButton
            :to="{ name: 'monitor-edit', params: { id: monitor.id } }"
            label="Edit"
            icon="i-lucide-pencil"
            color="neutral"
            variant="outline"
          />
          <UButton
            label="Delete"
            icon="i-lucide-trash-2"
            color="error"
            variant="outline"
            @click="deleteOpen = true"
          />
        </div>
      </div>

      <UAlert
        v-if="monitor.status === 'down'"
        color="error"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        title="Monitor is down"
        :description="downDescription"
      />

      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <UCard>
          <p class="text-xs font-medium uppercase tracking-wide text-muted">Status</p>
          <div class="mt-2">
            <MonitorStatusBadge :status="monitor.status" />
          </div>
          <p class="mt-2 text-xs text-muted">
            {{ monitor.consecutiveFailures }} consecutive failed
            {{ monitor.consecutiveFailures === 1 ? 'check' : 'checks' }}
          </p>
        </UCard>

        <UCard>
          <p class="text-xs font-medium uppercase tracking-wide text-muted">Uptime · 24 hours</p>
          <p class="mt-2 text-2xl font-semibold text-highlighted">
            {{ formatUptime(monitor.uptime24h) }}
          </p>
        </UCard>

        <UCard>
          <p class="text-xs font-medium uppercase tracking-wide text-muted">Uptime · 7 days</p>
          <p class="mt-2 text-2xl font-semibold text-highlighted">
            {{ formatUptime(monitor.uptime7d) }}
          </p>
        </UCard>

        <UCard>
          <p class="text-xs font-medium uppercase tracking-wide text-muted">Last check</p>
          <p class="mt-2 text-2xl font-semibold text-highlighted">
            {{ formatLatency(monitor.lastLatencyMs) }}
          </p>
          <p class="mt-2 text-xs text-muted">
            {{ formatDateTime(monitor.lastCheckedAt) }}
          </p>
        </UCard>
      </div>

      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <template #header>
          <div>
            <h2 class="font-semibold text-highlighted">Recent checks</h2>
            <p class="mt-1 text-sm text-muted">Last 100 checks, newest first.</p>
          </div>
        </template>

        <UTable
          :data="monitor.checks"
          :columns="checkColumns"
          empty="No checks recorded yet."
        >
          <template #checkedAt-cell="{ row }">
            <span class="whitespace-nowrap text-sm">
              {{ formatDateTime(row.original.checkedAt) }}
            </span>
          </template>

          <template #ok-cell="{ row }">
            <UBadge
              :color="row.original.ok ? 'success' : 'error'"
              variant="subtle"
              :label="row.original.ok ? 'Up' : 'Failed'"
            />
          </template>

          <template #statusCode-cell="{ row }">
            {{ row.original.statusCode ?? '—' }}
          </template>

          <template #latencyMs-cell="{ row }">
            {{ formatLatency(row.original.latencyMs) }}
          </template>

          <template #error-cell="{ row }">
            <span class="text-sm text-muted">{{ row.original.error ?? '—' }}</span>
          </template>
        </UTable>
      </UCard>

      <UModal
        v-model:open="deleteOpen"
        title="Delete monitor"
        :description="`Delete “${monitor.name}”?`"
      >
        <template #body>
          <p class="text-sm text-muted">
            This permanently deletes the monitor and all of its check history. This action cannot
            be undone.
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
    </template>
  </div>
</template>
