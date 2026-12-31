<script setup lang="ts">
import { useToast } from '@nuxt/ui/composables'
import { monitorInputSchema, type Monitor, type MonitorInput } from '@perch/shared'
import { reactive, ref, watch } from 'vue'
import { getErrorMessage } from '@/api/client'
import { useUpdateMonitor } from '@/queries/monitors'

const FORM_ID = 'edit-monitor-form'

const props = defineProps<{ monitor: Monitor | null }>()
const open = defineModel<boolean>('open', { default: false })
const toast = useToast()
const state = reactive<MonitorInput>({ name: '', url: '', enabled: true })
const formKey = ref(0)

const { mutateAsync: updateMonitor, isPending: saving } = useUpdateMonitor()

watch(open, (isOpen) => {
  if (!isOpen || !props.monitor) {
    return
  }
  state.name = props.monitor.name
  state.url = props.monitor.url
  state.enabled = props.monitor.enabled
  formKey.value += 1
})

async function onSubmit(event: { data: MonitorInput }) {
  if (!props.monitor) {
    return
  }
  try {
    await updateMonitor({ id: props.monitor.id, input: event.data })
    toast.add({ title: 'Monitor updated', description: event.data.name, color: 'success' })
    open.value = false
  } catch (error) {
    toast.add({
      title: 'Could not update monitor',
      description: getErrorMessage(error),
      color: 'error',
    })
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Edit monitor"
    description="Perch sends a GET request every 60 seconds and follows redirects. A 2xx response is up."
  >
    <template #body>
      <UForm
        :id="FORM_ID"
        :key="formKey"
        :state="state"
        :schema="monitorInputSchema"
        :disabled="saving"
        class="space-y-4"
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
      </UForm>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          label="Cancel"
          color="neutral"
          variant="outline"
          :disabled="saving"
          @click="open = false"
        />
        <UButton
          type="submit"
          :form="FORM_ID"
          label="Save changes"
          icon="i-lucide-check"
          :loading="saving"
        />
      </div>
    </template>
  </UModal>
</template>
