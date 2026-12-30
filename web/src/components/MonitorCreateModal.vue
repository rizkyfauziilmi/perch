<script setup lang="ts">
import { useToast } from '@nuxt/ui/composables'
import { reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getErrorMessage } from '@/api/client'
import { useCreateMonitor } from '@/queries/monitors'
import { monitorSchema, type MonitorFormData } from '@/utils/monitorSchema'

const FORM_ID = 'create-monitor-form'

const open = defineModel<boolean>('open', { default: false })
const router = useRouter()
const toast = useToast()
const state = reactive<MonitorFormData>({ name: '', url: '', enabled: true })
const formKey = ref(0)

const { mutateAsync: createMonitor, isPending: saving } = useCreateMonitor()

watch(open, (isOpen) => {
  if (!isOpen) {
    return
  }
  state.name = ''
  state.url = ''
  state.enabled = true
  formKey.value += 1
})

async function onSubmit(event: { data: MonitorFormData }) {
  try {
    const created = await createMonitor(event.data)
    toast.add({ title: 'Monitor created', description: created.name, color: 'success' })
    open.value = false
    await router.push({ name: 'monitor-detail', params: { id: created.id } })
  } catch (error) {
    toast.add({
      title: 'Could not create monitor',
      description: getErrorMessage(error),
      color: 'error',
    })
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Add monitor"
    description="Perch sends a GET request every 60 seconds and follows redirects. A 2xx response is up."
  >
    <template #body>
      <UForm
        :id="FORM_ID"
        :key="formKey"
        :state="state"
        :schema="monitorSchema"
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
          label="Create monitor"
          icon="i-lucide-plus"
          :loading="saving"
        />
      </div>
    </template>
  </UModal>
</template>
