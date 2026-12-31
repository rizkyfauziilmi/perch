<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    label: string
    value: string
    hint?: string
    icon?: string
    color?: 'primary' | 'success' | 'error' | 'warning' | 'neutral'
  }>(),
  { color: 'neutral' },
)

const iconClass = computed(() => {
  switch (props.color) {
    case 'primary':
      return 'text-primary'
    case 'success':
      return 'text-success'
    case 'error':
      return 'text-error'
    case 'warning':
      return 'text-warning'
    default:
      return 'text-muted'
  }
})
</script>

<template>
  <UCard :ui="{ body: 'p-4 sm:p-4' }">
    <div class="flex items-start justify-between gap-3">
      <p class="text-xs font-medium uppercase tracking-wide text-muted">{{ label }}</p>
      <UIcon v-if="icon" :name="icon" class="size-4 shrink-0" :class="iconClass" />
    </div>
    <p class="mt-2 text-2xl font-semibold text-highlighted">{{ value }}</p>
    <p v-if="hint" class="mt-1 text-xs text-muted">{{ hint }}</p>
  </UCard>
</template>
