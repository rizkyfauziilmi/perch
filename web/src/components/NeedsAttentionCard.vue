<script setup lang="ts">
import { useScrollShadow } from '@nuxt/ui/composables'
import { computed, ref } from 'vue'
import type { Monitor } from '@perch/shared'
import MonitorStatusBadge from '@/components/MonitorStatusBadge.vue'
import { formatDateTime, formatDuration, formatUptime } from '@/utils/format'

const props = defineProps<{ monitors: Monitor[] }>()

const scrollEl = ref<HTMLElement | null>(null)
const { style: scrollShadowStyle } = useScrollShadow(scrollEl)

const enabledMonitors = computed(() => props.monitors.filter((monitor) => monitor.enabled))
const enabledCount = computed(() => enabledMonitors.value.length)

const attentionMonitors = computed(() =>
  enabledMonitors.value
    .filter((monitor) => monitor.status !== 'up')
    .sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'down' ? -1 : 1
      }
      if (a.status === 'down') {
        const aSince = a.downSince ? Date.parse(a.downSince) : Number.POSITIVE_INFINITY
        const bSince = b.downSince ? Date.parse(b.downSince) : Number.POSITIVE_INFINITY
        if (aSince !== bSince) {
          return aSince - bSince
        }
        if (a.consecutiveFailures !== b.consecutiveFailures) {
          return b.consecutiveFailures - a.consecutiveFailures
        }
      }
      return a.name.localeCompare(b.name)
    }),
)

const downCount = computed(
  () => attentionMonitors.value.filter((monitor) => monitor.status === 'down').length,
)
const pendingCount = computed(
  () => attentionMonitors.value.filter((monitor) => monitor.status === 'pending').length,
)

function description(monitor: Monitor): string {
  if (monitor.status === 'down') {
    return monitor.downSince
      ? `Down for ${formatDuration(monitor.downSince)}`
      : 'This monitor is down.'
  }
  return monitor.lastCheckedAt
    ? 'Waiting for a successful check.'
    : 'Waiting for the first check.'
}

function uptimeColor(monitor: Monitor): 'success' | 'warning' | 'error' {
  if (monitor.status === 'down') {
    return 'error'
  }
  return (monitor.uptime24h ?? 100) < 99 ? 'warning' : 'success'
}

function failureLabel(count: number): string {
  return `${count} consecutive failed ${count === 1 ? 'check' : 'checks'}`
}
</script>

<template>
  <UCard
    class="flex h-[540px] flex-col xl:h-[420px]"
    :ui="{
      header: 'shrink-0',
      body: 'min-h-0 flex-1 overflow-hidden p-0 sm:p-0',
    }"
  >
    <template #header>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div class="flex items-center gap-1.5">
            <h2 class="font-semibold text-highlighted">Needs attention</h2>
            <UTooltip
              text="Down after 3 consecutive failures. Pending until the first check completes."
            >
              <UIcon name="i-lucide-info" class="size-4 text-muted" />
            </UTooltip>
          </div>
          <p class="mt-1 text-sm text-muted">
            Enabled monitors that are down or still pending.
          </p>
        </div>

        <div v-if="enabledCount > 0" class="flex flex-wrap gap-1.5">
          <UBadge
            v-if="downCount > 0"
            :label="`${downCount} down`"
            color="error"
            variant="subtle"
            size="sm"
          />
          <UBadge
            v-if="pendingCount > 0"
            :label="`${pendingCount} pending`"
            color="warning"
            variant="subtle"
            size="sm"
          />
          <UBadge
            v-if="attentionMonitors.length === 0"
            label="All clear"
            icon="i-lucide-check"
            color="success"
            variant="subtle"
            size="sm"
          />
        </div>
      </div>
    </template>

    <div
      ref="scrollEl"
      :style="scrollShadowStyle"
      class="h-full overflow-y-auto p-4 sm:p-6"
    >
      <UEmpty
        v-if="enabledCount === 0"
        icon="i-lucide-pause-circle"
        title="No enabled monitors"
        description="Enable a monitor to start tracking its health here."
        class="py-8"
      />

      <UEmpty
        v-else-if="attentionMonitors.length === 0"
        icon="i-lucide-shield-check"
        title="All systems operational"
        :description="`${enabledCount} of ${enabledCount} enabled monitors are up.`"
        class="py-8"
      >
        <template #actions>
          <UButton
            :to="{ name: 'monitors' }"
            label="View monitors"
            color="neutral"
            variant="outline"
            size="sm"
          />
        </template>
      </UEmpty>

      <div v-else class="space-y-3">
      <div
        v-for="monitor in attentionMonitors"
        :key="monitor.id"
        class="rounded-lg border border-default border-l-4 p-4"
        :class="
          monitor.status === 'down'
            ? 'border-l-error bg-error/5'
            : 'border-l-warning bg-warning/5'
        "
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex min-w-0 items-start gap-3">
            <span
              class="flex size-9 shrink-0 items-center justify-center rounded-full"
              :class="
                monitor.status === 'down'
                  ? 'bg-error/10 text-error'
                  : 'bg-warning/10 text-warning'
              "
            >
              <UIcon
                :name="monitor.status === 'down' ? 'i-lucide-circle-x' : 'i-lucide-clock'"
                class="size-5"
              />
            </span>

            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <UButton
                  :to="{ name: 'monitor-detail', params: { id: monitor.id } }"
                  :label="monitor.name"
                  color="neutral"
                  variant="link"
                  class="p-0 font-medium"
                />
                <MonitorStatusBadge :status="monitor.status" />
              </div>
              <p class="max-w-md truncate text-xs text-muted">{{ monitor.url }}</p>
              <p class="text-sm text-muted">{{ description(monitor) }}</p>
            </div>
          </div>

          <UButton
            :to="{ name: 'monitor-detail', params: { id: monitor.id } }"
            label="View"
            trailing-icon="i-lucide-arrow-right"
            color="neutral"
            variant="outline"
            size="sm"
          />
        </div>

        <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-default/60 pt-3">
          <span
            v-if="monitor.status === 'down'"
            class="inline-flex items-center gap-1.5 text-xs text-muted"
          >
            <UIcon name="i-lucide-circle-alert" class="size-3.5" />
            {{ failureLabel(monitor.consecutiveFailures) }}
          </span>
          <span class="inline-flex items-center gap-1.5 text-xs text-muted">
            <UIcon name="i-lucide-history" class="size-3.5" />
            Last checked {{ formatDateTime(monitor.lastCheckedAt) }}
          </span>

          <div class="flex min-w-36 flex-1 items-center gap-2">
            <span class="whitespace-nowrap text-xs text-muted">24h uptime</span>
            <template v-if="monitor.uptime24h !== null">
              <UProgress
                :model-value="monitor.uptime24h"
                :max="100"
                :color="uptimeColor(monitor)"
                size="xs"
                class="min-w-16 flex-1"
              />
              <span class="w-12 text-right text-xs font-medium tabular-nums text-highlighted">
                {{ formatUptime(monitor.uptime24h) }}
              </span>
            </template>
            <span v-else class="text-xs text-muted">—</span>
          </div>
        </div>
      </div>
      </div>
    </div>
  </UCard>
</template>
