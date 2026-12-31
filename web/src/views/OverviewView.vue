<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui/components/Table.vue'
import { computed, ref } from 'vue'
import { getErrorMessage } from '@/api/client'
import type { Monitor } from '@perch/shared'
import MonitorCreateModal from '@/components/MonitorCreateModal.vue'
import MonitorStatusBadge from '@/components/MonitorStatusBadge.vue'
import NeedsAttentionCard from '@/components/NeedsAttentionCard.vue'
import StatCard from '@/components/StatCard.vue'
import StatusDistributionCard from '@/components/StatusDistributionCard.vue'
import { useMonitors } from '@/queries/monitors'
import {
  formatDateTime,
  formatLatency,
  formatUptime,
} from '@/utils/format'

const {
  data,
  isPending,
  isError,
  isFetching,
  error,
  refetch,
} = useMonitors()

const monitors = computed(() => data.value ?? [])
const createOpen = ref(false)
const enabledMonitors = computed(() => monitors.value.filter((monitor) => monitor.enabled))
const disabledCount = computed(() => monitors.value.length - enabledMonitors.value.length)

const upCount = computed(
  () => enabledMonitors.value.filter((monitor) => monitor.status === 'up').length,
)
const downCount = computed(
  () => enabledMonitors.value.filter((monitor) => monitor.status === 'down').length,
)
const pendingCount = computed(
  () => enabledMonitors.value.filter((monitor) => monitor.status === 'pending').length,
)

const averageUptime24h = computed(() => {
  const values = enabledMonitors.value
    .map((monitor) => monitor.uptime24h)
    .filter((value): value is number => value !== null)
  if (values.length === 0) {
    return null
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length
})

const recentChecks = computed(() =>
  monitors.value
    .filter((monitor) => monitor.lastCheckedAt !== null)
    .sort((a, b) => (b.lastCheckedAt ?? '').localeCompare(a.lastCheckedAt ?? ''))
    .slice(0, 6),
)

const recentColumns: TableColumn<Monitor>[] = [
  { accessorKey: 'name', header: 'Monitor' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'lastCheckedAt', header: 'Last check' },
  { accessorKey: 'lastLatencyMs', header: 'Latency' },
  { accessorKey: 'uptime24h', header: '24h uptime' },
]

</script>

<template>
  <UDashboardPanel>
    <template #header>
      <UDashboardNavbar title="Overview">
        <template #right>
          <UButton
            label="Add monitor"
            icon="i-lucide-plus"
            @click="createOpen = true"
          />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="space-y-6">
        <p class="text-sm text-muted">
          Status of your HTTP and HTTPS endpoints. Checks run every 60 seconds and this page
          refreshes every 30 seconds.
        </p>

        <UCard v-if="isPending">
          <div class="space-y-6">
            <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <USkeleton v-for="card in 5" :key="card" class="h-24 w-full" />
            </div>
            <USkeleton class="h-64 w-full" />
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
            <UButton
              label="Add monitor"
              icon="i-lucide-plus"
              @click="createOpen = true"
            />
          </template>
        </UEmpty>

        <template v-else>
          <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              label="Monitors"
              :value="String(monitors.length)"
              :hint="`${enabledMonitors.length} enabled · ${disabledCount} disabled`"
              icon="i-lucide-activity"
              color="primary"
            />
            <StatCard
              label="Up"
              :value="String(upCount)"
              hint="Enabled monitors"
              icon="i-lucide-circle-check"
              color="success"
            />
            <StatCard
              label="Down"
              :value="String(downCount)"
              hint="Enabled monitors"
              icon="i-lucide-circle-x"
              color="error"
            />
            <StatCard
              label="Pending"
              :value="String(pendingCount)"
              hint="Enabled monitors"
              icon="i-lucide-clock"
              color="warning"
            />
            <StatCard
              label="Avg uptime · 24h"
              :value="formatUptime(averageUptime24h)"
              hint="Enabled monitors with data"
              icon="i-lucide-gauge"
              color="primary"
            />
          </div>

          <div class="grid gap-4 lg:grid-cols-5">
            <StatusDistributionCard :monitors="monitors" class="lg:col-span-2" />
            <NeedsAttentionCard :monitors="monitors" class="lg:col-span-3" />
          </div>

          <UCard :ui="{ body: 'p-0 sm:p-0' }">
            <template #header>
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 class="font-semibold text-highlighted">Recently checked</h2>
                  <p class="mt-1 text-sm text-muted">Latest results across all monitors.</p>
                </div>
                <UButton
                  :to="{ name: 'monitors' }"
                  label="View all monitors"
                  trailing-icon="i-lucide-arrow-right"
                  color="neutral"
                  variant="outline"
                  size="sm"
                />
              </div>
            </template>

            <UTable
              v-if="recentChecks.length > 0"
              :data="recentChecks"
              :columns="recentColumns"
            >
              <template #name-cell="{ row }">
                <UButton
                  :to="{ name: 'monitor-detail', params: { id: row.original.id } }"
                  :label="row.original.name"
                  color="neutral"
                  variant="link"
                  class="p-0 font-medium"
                />
              </template>

              <template #status-cell="{ row }">
                <MonitorStatusBadge :status="row.original.status" />
              </template>

              <template #lastCheckedAt-cell="{ row }">
                <span class="whitespace-nowrap text-sm">
                  {{ formatDateTime(row.original.lastCheckedAt) }}
                </span>
              </template>

              <template #lastLatencyMs-cell="{ row }">
                {{ formatLatency(row.original.lastLatencyMs) }}
              </template>

              <template #uptime24h-cell="{ row }">
                {{ formatUptime(row.original.uptime24h) }}
              </template>
            </UTable>
            <p v-else class="px-4 py-8 text-center text-sm text-muted">
              No checks recorded yet.
            </p>
          </UCard>
        </template>

        <MonitorCreateModal v-model:open="createOpen" />
      </div>
    </template>
  </UDashboardPanel>
</template>
