<script setup lang="ts">
import { computed } from 'vue'
import type { Monitor } from '@perch/shared'

const props = defineProps<{ monitors: Monitor[] }>()

const enabledMonitors = computed(() => props.monitors.filter((monitor) => monitor.enabled))
const total = computed(() => enabledMonitors.value.length)
const disabledCount = computed(() => props.monitors.length - total.value)

const upCount = computed(
  () => enabledMonitors.value.filter((monitor) => monitor.status === 'up').length,
)
const downCount = computed(
  () => enabledMonitors.value.filter((monitor) => monitor.status === 'down').length,
)
const pendingCount = computed(
  () => enabledMonitors.value.filter((monitor) => monitor.status === 'pending').length,
)

const statusData = computed(() => [
  { status: 'Up', count: upCount.value },
  { status: 'Down', count: downCount.value },
  { status: 'Pending', count: pendingCount.value },
])

const rows = computed(() => [
  { key: 'up' as const, label: 'Up', count: upCount.value, dotClass: 'bg-success' },
  { key: 'down' as const, label: 'Down', count: downCount.value, dotClass: 'bg-error' },
  { key: 'pending' as const, label: 'Pending', count: pendingCount.value, dotClass: 'bg-warning' },
])

function percent(count: number): string {
  if (total.value === 0) {
    return '0%'
  }
  return `${Math.round((count / total.value) * 100)}%`
}
</script>

<template>
  <UCard
    class="flex h-[540px] flex-col xl:h-[420px]"
    :ui="{
      header: 'shrink-0',
      body: 'flex flex-1 flex-col justify-center overflow-y-auto',
    }"
  >
    <template #header>
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="font-semibold text-highlighted">Status distribution</h2>
          <p class="mt-1 text-sm text-muted">Enabled monitors only.</p>
        </div>
        <UBadge
          v-if="disabledCount > 0"
          :label="`${disabledCount} disabled`"
          color="neutral"
          variant="subtle"
          size="sm"
        />
      </div>
    </template>

    <UEmpty
      v-if="total === 0"
      icon="i-lucide-pie-chart"
      title="No enabled monitors"
      description="Enable a monitor to see its status distribution."
      class="py-8"
    />

    <template v-else>
      <div class="flex flex-col gap-5 xl:flex-row xl:items-center">
        <div class="min-w-0 flex-1">
          <UChart
            type="donut"
            :data="statusData"
            index="status"
            :categories="[{ key: 'count', label: 'Monitors' }]"
            :colors="['success', 'error', 'warning']"
            :height="200"
            :thickness="26"
            :legend="false"
            :format="(value: number) => String(value)"
            aria-label="Monitor status distribution"
          >
            <template #center>
              <span class="text-3xl font-semibold text-highlighted">{{ total }}</span>
              <span class="text-xs text-muted">enabled</span>
            </template>
          </UChart>
        </div>

        <div class="flex flex-col gap-1.5 xl:min-w-40 xl:flex-1">
          <UButton
            v-for="row in rows"
            :key="row.key"
            :to="{ name: 'monitors', query: { status: row.key } }"
            color="neutral"
            variant="ghost"
            block
            class="justify-between gap-2 px-2.5 py-2"
          >
            <span class="flex min-w-0 items-center gap-2">
              <span class="size-2.5 shrink-0 rounded-full" :class="row.dotClass" />
              <span class="text-sm font-medium text-highlighted">{{ row.label }}</span>
            </span>
            <span class="flex items-center gap-2">
              <span class="text-sm font-semibold tabular-nums text-highlighted">
                {{ row.count }}
              </span>
              <span class="w-10 text-right text-xs tabular-nums text-muted">
                {{ percent(row.count) }}
              </span>
              <UIcon name="i-lucide-chevron-right" class="size-4 text-muted" />
            </span>
          </UButton>
        </div>
      </div>

      <p v-if="disabledCount > 0" class="mt-4 text-xs text-muted">
        Disabled monitors are excluded from this chart.
      </p>
    </template>
  </UCard>
</template>
