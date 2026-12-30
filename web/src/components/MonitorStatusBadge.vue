<script setup lang="ts">
import { computed } from 'vue'
import type { MonitorStatus } from '@/api/monitors'

const props = defineProps<{ status: MonitorStatus }>()

const meta = computed(() => {
  switch (props.status) {
    case 'up':
      return { color: 'success', icon: 'i-lucide-circle-check', label: 'Up' } as const
    case 'down':
      return { color: 'error', icon: 'i-lucide-circle-x', label: 'Down' } as const
    default:
      return { color: 'neutral', icon: 'i-lucide-clock', label: 'Pending' } as const
  }
})
</script>

<template>
  <UBadge :color="meta.color" variant="subtle" :icon="meta.icon" :label="meta.label" />
</template>
