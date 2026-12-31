<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui/components/Table.vue'
import { useToast } from '@nuxt/ui/composables'
import { getPaginationRowModel } from '@tanstack/vue-table'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ApiError, getErrorMessage } from '@/api/client'
import type { Check } from '@perch/shared'
import MonitorEditModal from '@/components/MonitorEditModal.vue'
import MonitorStatusBadge from '@/components/MonitorStatusBadge.vue'
import StatCard from '@/components/StatCard.vue'
import { useDeleteMonitor, useMonitor } from '@/queries/monitors'
import {
  formatChartTime,
  formatClockTime,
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
  dataUpdatedAt,
} = useMonitor(() => props.id, { refetchInterval: 5_000 })

const { mutateAsync: deleteMonitor, isPending: isDeleting } = useDeleteMonitor()
const deleteOpen = ref(false)
const editOpen = ref(false)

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

const latencyData = computed(() =>
  [...(monitor.value?.checks ?? [])]
    .reverse()
    .filter((check) => check.latencyMs !== null)
    .map((check) => ({
      time: formatChartTime(check.checkedAt),
      latencyMs: check.latencyMs ?? 0,
    })),
)

const checkPagination = ref({ pageIndex: 0, pageSize: 10 })
const checkPaginationOptions = { getPaginationRowModel: getPaginationRowModel() }

const checksCount = computed(() => monitor.value?.checks.length ?? 0)
const rangeStart = computed(() =>
  checksCount.value === 0 ? 0 : checkPagination.value.pageIndex * checkPagination.value.pageSize + 1,
)
const rangeEnd = computed(() =>
  Math.min((checkPagination.value.pageIndex + 1) * checkPagination.value.pageSize, checksCount.value),
)

watch(
  () => props.id,
  () => {
    checkPagination.value = { ...checkPagination.value, pageIndex: 0 }
  },
)

watch(
  () => checksCount.value,
  (length) => {
    const lastPage = Math.max(0, Math.ceil(length / checkPagination.value.pageSize) - 1)
    if (checkPagination.value.pageIndex > lastPage) {
      checkPagination.value = { ...checkPagination.value, pageIndex: lastPage }
    }
  },
)

function setCheckPage(page: number) {
  checkPagination.value = { ...checkPagination.value, pageIndex: page - 1 }
}

function formatLatencyValue(value: number): string {
  return `${value} ms`
}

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
  <UDashboardPanel>
    <template #header>
      <UDashboardNavbar :title="monitor?.name ?? 'Monitor'">
        <template #leading>
          <UButton
            :to="{ name: 'monitors' }"
            icon="i-lucide-arrow-left"
            color="neutral"
            variant="ghost"
            square
            aria-label="Back to monitors"
          />
        </template>
        <template #right>
          <div v-if="monitor" class="flex gap-2">
            <UButton
              label="Edit"
              icon="i-lucide-pencil"
              color="neutral"
              variant="outline"
              @click="editOpen = true"
            />
            <UButton
              label="Delete"
              icon="i-lucide-trash-2"
              color="error"
              variant="outline"
              @click="deleteOpen = true"
            />
          </div>
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="space-y-6">
        <UCard v-if="isPending">
          <div class="space-y-4">
            <USkeleton class="h-4 w-80" />
            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <USkeleton v-for="card in 4" :key="card" class="h-24 w-full" />
            </div>
            <USkeleton class="h-64 w-full" />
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
          <UButton
            :to="{ name: 'monitors' }"
            label="Back to monitors"
            color="neutral"
            variant="outline"
          />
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
            <UButton
              :to="{ name: 'monitors' }"
              label="Back to monitors"
              color="neutral"
              variant="ghost"
            />
          </div>
        </div>

        <template v-else-if="monitor">
          <div class="flex flex-wrap items-center gap-2">
            <MonitorStatusBadge :status="monitor.status" />
            <UBadge
              v-if="!monitor.enabled"
              label="Disabled"
              color="neutral"
              variant="outline"
              size="sm"
            />
            <ULink
              :to="monitor.url"
              target="_blank"
              rel="noopener noreferrer"
              class="min-w-0 break-all text-sm text-muted hover:text-primary"
            >
              {{ monitor.url }}
            </ULink>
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
            <UCard :ui="{ body: 'p-4 sm:p-4' }">
              <p class="text-xs font-medium uppercase tracking-wide text-muted">Status</p>
              <div class="mt-2">
                <MonitorStatusBadge :status="monitor.status" />
              </div>
              <p class="mt-2 text-xs text-muted">
                {{ monitor.consecutiveFailures }} consecutive failed
                {{ monitor.consecutiveFailures === 1 ? 'check' : 'checks' }}
              </p>
            </UCard>

            <StatCard
              label="Uptime · 24 hours"
              :value="formatUptime(monitor.uptime24h)"
              icon="i-lucide-gauge"
              color="primary"
            />

            <StatCard
              label="Uptime · 7 days"
              :value="formatUptime(monitor.uptime7d)"
              icon="i-lucide-calendar-days"
              color="primary"
            />

            <StatCard
              label="Last latency"
              :value="formatLatency(monitor.lastLatencyMs)"
              :hint="formatDateTime(monitor.lastCheckedAt)"
              icon="i-lucide-timer"
              color="neutral"
            />
          </div>

          <UCard>
            <template #header>
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 class="font-semibold text-highlighted">Recent latency</h2>
                  <p class="mt-1 text-sm text-muted">
                    Response time from the last 100 checks with recorded latency (about 100 minutes
                    at a 60-second interval).
                  </p>
                </div>
                <div class="flex flex-col items-start gap-1 sm:items-end">
                  <span
                    class="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success"
                  >
                    <span class="relative flex size-2">
                      <span
                        class="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-75"
                      />
                      <span class="relative inline-flex size-2 rounded-full bg-success" />
                    </span>
                    Live · refresh every 5s
                  </span>
                  <span class="text-xs text-muted">
                    Last updated {{ formatClockTime(dataUpdatedAt) }}
                  </span>
                </div>
              </div>
            </template>

            <UChart
              v-if="latencyData.length > 0"
              type="area"
              :data="latencyData"
              index="time"
              :categories="[{ key: 'latencyMs', label: 'Latency (ms)' }]"
              :colors="['primary']"
              curve="monotone"
              :transition="true"
              :height="260"
              :legend="false"
              :format="formatLatencyValue"
              x-label="Check time"
              y-label="Latency (ms)"
              aria-label="Recent latency by check"
            />
            <p v-else class="py-12 text-center text-sm text-muted">
              No latency recorded yet.
            </p>
          </UCard>

          <UCard :ui="{ body: 'p-0 sm:p-0' }">
            <template #header>
              <div>
                <h2 class="font-semibold text-highlighted">Recent checks</h2>
                <p class="mt-1 text-sm text-muted">Last 100 checks, newest first.</p>
              </div>
            </template>

            <UTable
              v-model:pagination="checkPagination"
              :data="monitor.checks"
              :columns="checkColumns"
              :pagination-options="checkPaginationOptions"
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

            <div
              v-if="checksCount > 0"
              class="flex flex-wrap items-center justify-between gap-3 border-t border-default px-4 py-3"
            >
              <p class="text-sm text-muted">
                Showing {{ rangeStart }}–{{ rangeEnd }} of {{ checksCount }}
              </p>
              <UPagination
                :page="checkPagination.pageIndex + 1"
                :items-per-page="checkPagination.pageSize"
                :total="checksCount"
                @update:page="setCheckPage"
              />
            </div>
          </UCard>

          <MonitorEditModal v-model:open="editOpen" :monitor="monitor" />

          <UModal
            v-model:open="deleteOpen"
            title="Delete monitor"
            :description="`Delete “${monitor.name}”?`"
          >
            <template #body>
              <p class="text-sm text-muted">
                This permanently deletes the monitor and all of its check history. This action
                cannot be undone.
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
  </UDashboardPanel>
</template>
