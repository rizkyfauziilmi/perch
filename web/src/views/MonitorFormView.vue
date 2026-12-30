<script setup lang="ts">
import { useToast } from '@nuxt/ui/composables'
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getErrorMessage } from '@/api/client'
import {
  useCreateMonitor,
  useMonitor,
  useUpdateMonitor,
} from '@/queries/monitors'
import { monitorSchema, type MonitorFormData } from '@/utils/monitorSchema'

const props = defineProps<{ id?: number }>()

const router = useRouter()
const toast = useToast()

const isEdit = computed(() => props.id !== undefined)
const state = reactive<MonitorFormData>({ name: '', url: '', enabled: true })
const initializedId = ref<number | null>(null)

const {
  data: monitor,
  isPending: isLoadingMonitor,
  isError: isMonitorError,
  error: monitorError,
  refetch: refetchMonitor,
} = useMonitor(() => props.id ?? 0, {
  enabled: () => props.id !== undefined,
  refetchInterval: false,
})

const { mutateAsync: createMonitor, isPending: isCreating } = useCreateMonitor()
const { mutateAsync: updateMonitor, isPending: isUpdating } = useUpdateMonitor()
const saving = computed(() => isCreating.value || isUpdating.value)

const cancelTo = computed(() =>
  props.id !== undefined
    ? { name: 'monitor-detail', params: { id: props.id } }
    : { name: 'monitors' },
)

watch(
  monitor,
  (detail) => {
    if (!detail || initializedId.value === detail.id) {
      return
    }
    state.name = detail.name
    state.url = detail.url
    state.enabled = detail.enabled
    initializedId.value = detail.id
  },
  { immediate: true },
)

watch(
  () => props.id,
  (id) => {
    initializedId.value = null
    if (id === undefined) {
      state.name = ''
      state.url = ''
      state.enabled = true
    }
  },
)

async function onSubmit(event: { data: MonitorFormData }) {
  try {
    if (props.id !== undefined) {
      await updateMonitor({ id: props.id, input: event.data })
      toast.add({ title: 'Monitor updated', description: event.data.name, color: 'success' })
      await router.push({ name: 'monitor-detail', params: { id: props.id } })
    } else {
      const created = await createMonitor(event.data)
      toast.add({ title: 'Monitor created', description: created.name, color: 'success' })
      await router.push({ name: 'monitor-detail', params: { id: created.id } })
    }
  } catch (error) {
    toast.add({
      title: isEdit.value ? 'Could not update monitor' : 'Could not create monitor',
      description: getErrorMessage(error),
      color: 'error',
    })
  }
}
</script>

<template>
  <div class="space-y-6">
    <UButton
      :to="cancelTo"
      label="Back"
      icon="i-lucide-arrow-left"
      color="neutral"
      variant="ghost"
      class="-ml-2"
    />

    <div>
      <h1 class="text-2xl font-semibold text-highlighted">
        {{ isEdit ? 'Edit monitor' : 'Add monitor' }}
      </h1>
      <p class="mt-1 text-sm text-muted">
        Perch sends a GET request every 60 seconds and follows redirects. A 2xx response is up.
      </p>
    </div>

    <UCard v-if="isEdit && isLoadingMonitor">
      <div class="space-y-4">
        <USkeleton class="h-10 w-full" />
        <USkeleton class="h-10 w-full" />
        <USkeleton class="h-8 w-48" />
      </div>
    </UCard>

    <div v-else-if="isEdit && isMonitorError" class="space-y-3">
      <UAlert
        color="error"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        title="Could not load monitor"
        :description="getErrorMessage(monitorError)"
      />
      <div class="flex gap-2">
        <UButton
          label="Retry"
          icon="i-lucide-refresh-cw"
          color="neutral"
          variant="outline"
          @click="() => { void refetchMonitor() }"
        />
        <UButton
          :to="{ name: 'monitors' }"
          label="Back to monitors"
          color="neutral"
          variant="ghost"
        />
      </div>
    </div>

    <UCard v-else>
      <div class="space-y-4">
        <UForm
          :state="state"
          :schema="monitorSchema"
          :disabled="saving"
          class="space-y-6"
          @submit="onSubmit"
        >
          <UFormField
            label="Name"
            name="name"
            description="A short label shown on the dashboard."
            required
          >
            <UInput
              v-model="state.name"
              placeholder="My website"
              autocomplete="off"
              class="w-full"
            />
          </UFormField>

          <UFormField
            label="URL"
            name="url"
            description="HTTP or HTTPS URL, up to 2048 characters."
            required
          >
            <UInput
              v-model="state.url"
              type="url"
              placeholder="https://example.com"
              autocomplete="off"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Monitoring" name="enabled">
            <USwitch
              v-model="state.enabled"
              :label="state.enabled ? 'Enabled' : 'Disabled'"
              :description="
                state.enabled
                  ? 'This monitor is checked every 60 seconds.'
                  : 'Checks are paused for this monitor.'
              "
            />
          </UFormField>

          <div class="flex flex-wrap justify-end gap-2">
            <UButton
              :to="cancelTo"
              label="Cancel"
              color="neutral"
              variant="outline"
              :disabled="saving"
            />
            <UButton
              type="submit"
              :label="isEdit ? 'Save changes' : 'Create monitor'"
              icon="i-lucide-check"
              :loading="saving"
            />
          </div>
        </UForm>
      </div>
    </UCard>
  </div>
</template>
