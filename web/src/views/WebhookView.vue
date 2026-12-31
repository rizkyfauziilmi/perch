<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui/components/Table.vue'
import { useToast } from '@nuxt/ui/composables'
import {
  webhookUpdateSchema,
  type WebhookDeliveryOutcome,
  type WebhookDeliverySummary,
  type WebhookEvent,
  type WebhookUpdateInput,
} from '@perch/shared'
import { getPaginationRowModel } from '@tanstack/vue-table'
import { computed, reactive, ref, watch } from 'vue'
import { getErrorMessage } from '@/api/client'
import {
  useUpdateWebhook,
  useWebhook,
  useWebhookDeliveries,
  useWebhookDelivery,
} from '@/queries/webhook'
import { formatDateTime } from '@/utils/format'

type EventFilter = 'all' | WebhookEvent
type OutcomeFilter = 'all' | WebhookDeliveryOutcome

const columns: TableColumn<WebhookDeliverySummary>[] = [
  { accessorKey: 'attemptedAt', header: 'Attempted' },
  { accessorKey: 'event', header: 'Event' },
  { id: 'monitor', header: 'Monitor' },
  { accessorKey: 'outcome', header: 'Result' },
  { accessorKey: 'httpStatus', header: 'HTTP' },
  { accessorKey: 'durationMs', header: 'Duration' },
  { id: 'actions', header: '' },
]

const eventOptions: { label: string; value: EventFilter }[] = [
  { label: 'All events', value: 'all' },
  { label: 'Down', value: 'down' },
  { label: 'Up', value: 'up' },
]

const outcomeOptions: { label: string; value: OutcomeFilter }[] = [
  { label: 'All results', value: 'all' },
  { label: 'Delivered', value: 'delivered' },
  { label: 'Failed', value: 'failed' },
]

const toast = useToast()

const {
  data: webhook,
  isPending: webhookPending,
  isError: webhookError,
  isFetching: webhookFetching,
  error: webhookLoadError,
  refetch: refetchWebhook,
} = useWebhook()
const { mutateAsync: saveWebhook, isPending: savingWebhook } = useUpdateWebhook()

const formState = reactive({ url: '' })
const showUrl = ref(false)
const toggling = ref(false)

watch(
  () => webhook.value?.url,
  (url) => {
    formState.url = url ?? ''
  },
  { immediate: true },
)

const webhookActive = computed(() =>
  Boolean(webhook.value?.url && webhook.value.enabled),
)
const webhookEnabled = computed(() => webhook.value?.enabled ?? false)
const urlChanged = computed(
  () => formState.url.trim() !== (webhook.value?.url ?? ''),
)
const switchDescription = computed(() => {
  if (!webhook.value?.url) {
    return 'Save a webhook URL to enable delivery.'
  }
  return webhook.value.enabled
    ? 'Down and recovery alerts are sent to the saved URL.'
    : 'Disabled without deleting the saved URL.'
})

async function onSubmit(event: { data: WebhookUpdateInput }) {
  try {
    const saved = await saveWebhook(event.data)
    formState.url = saved.url ?? ''
    showUrl.value = false
    if (!saved.url) {
      toast.add({
        title: 'Webhook URL cleared',
        description: 'No webhook requests will be sent.',
        color: 'success',
      })
    } else if (!saved.enabled) {
      toast.add({
        title: 'Webhook URL saved',
        description: 'Webhook delivery is currently disabled. Enable the switch to start sending alerts.',
        color: 'success',
      })
    } else {
      toast.add({
        title: 'Webhook saved',
        description: 'Future down and recovery alerts will use this URL.',
        color: 'success',
      })
    }
  } catch (error) {
    toast.add({
      title: 'Could not save webhook',
      description: getErrorMessage(error),
      color: 'error',
    })
  }
}

async function toggleWebhook(next: boolean) {
  if (toggling.value || !webhook.value) {
    return
  }
  toggling.value = true
  try {
    const saved = await saveWebhook({ enabled: next })
    toast.add({
      title: saved.enabled ? 'Webhook enabled' : 'Webhook disabled',
      description: saved.enabled
        ? 'Future down and recovery alerts will be sent.'
        : 'No webhook requests will be sent. The saved URL is kept.',
      color: 'success',
    })
  } catch (error) {
    toast.add({
      title: next ? 'Could not enable webhook' : 'Could not disable webhook',
      description: getErrorMessage(error),
      color: 'error',
    })
  } finally {
    toggling.value = false
  }
}

const {
  data: deliveries,
  isPending: deliveriesPending,
  isError: deliveriesError,
  isFetching: deliveriesFetching,
  error: deliveriesLoadError,
  refetch: refetchDeliveries,
} = useWebhookDeliveries()

const deliveryRows = computed(() => deliveries.value ?? [])
const search = ref('')
const eventFilter = ref<EventFilter>('all')
const outcomeFilter = ref<OutcomeFilter>('all')
const pagination = ref({ pageIndex: 0, pageSize: 10 })
const paginationOptions = { getPaginationRowModel: getPaginationRowModel() }

const filteredDeliveries = computed(() => {
  const query = search.value.trim().toLowerCase()
  return deliveryRows.value.filter((delivery) => {
    if (
      query &&
      !`${delivery.monitor.name} ${delivery.monitor.url}`.toLowerCase().includes(query)
    ) {
      return false
    }
    if (eventFilter.value !== 'all' && delivery.event !== eventFilter.value) {
      return false
    }
    if (outcomeFilter.value !== 'all' && delivery.outcome !== outcomeFilter.value) {
      return false
    }
    return true
  })
})

const hasFilters = computed(
  () =>
    search.value.trim() !== '' ||
    eventFilter.value !== 'all' ||
    outcomeFilter.value !== 'all',
)

const rangeStart = computed(() =>
  filteredDeliveries.value.length === 0
    ? 0
    : pagination.value.pageIndex * pagination.value.pageSize + 1,
)
const rangeEnd = computed(() =>
  Math.min(
    (pagination.value.pageIndex + 1) * pagination.value.pageSize,
    filteredDeliveries.value.length,
  ),
)

watch([search, eventFilter, outcomeFilter], () => {
  pagination.value = { ...pagination.value, pageIndex: 0 }
})

watch(
  () => filteredDeliveries.value.length,
  (length) => {
    const lastPage = Math.max(0, Math.ceil(length / pagination.value.pageSize) - 1)
    if (pagination.value.pageIndex > lastPage) {
      pagination.value = { ...pagination.value, pageIndex: lastPage }
    }
  },
)

function resetFilters() {
  search.value = ''
  eventFilter.value = 'all'
  outcomeFilter.value = 'all'
}

function setPage(page: number) {
  pagination.value = { ...pagination.value, pageIndex: page - 1 }
}

const detailOpen = ref(false)
const selectedId = ref<number | null>(null)
const {
  data: delivery,
  isPending: deliveryPending,
  isError: deliveryError,
  isFetching: deliveryFetching,
  error: deliveryLoadError,
  refetch: refetchDelivery,
} = useWebhookDelivery(selectedId)

function openDelivery(id: number) {
  selectedId.value = id
  detailOpen.value = true
}

const prettyPayload = computed(() =>
  delivery.value ? JSON.stringify(delivery.value.payload, null, 2) : '',
)

async function copyPayload() {
  if (!prettyPayload.value) {
    return
  }
  try {
    await navigator.clipboard.writeText(prettyPayload.value)
    toast.add({ title: 'Payload copied', color: 'success' })
  } catch {
    toast.add({
      title: 'Could not copy payload',
      description: 'Your browser blocked clipboard access.',
      color: 'error',
    })
  }
}
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <UDashboardNavbar title="Webhook" />
    </template>

    <template #body>
      <div class="space-y-6">
        <p class="text-sm text-muted">
          Configure the global alert webhook and inspect recent delivery attempts.
        </p>

        <UCard>
          <template #header>
            <div class="flex items-start justify-between gap-3">
              <div>
                <h2 class="font-semibold text-highlighted">Destination</h2>
                <p class="mt-1 text-sm text-muted">
                  Receive one JSON POST for each down and recovery transition.
                </p>
              </div>
              <UBadge
                v-if="!webhookPending && !webhookError"
                :label="webhookActive ? 'Active' : 'Disabled'"
                :color="webhookActive ? 'success' : 'neutral'"
                variant="subtle"
                size="sm"
              />
            </div>
          </template>

          <div v-if="webhookPending" class="space-y-3">
            <USkeleton class="h-4 w-32" />
            <USkeleton class="h-8 w-full" />
            <USkeleton class="h-8 w-24 self-end" />
          </div>

          <div v-else-if="webhookError" class="space-y-3">
            <UAlert
              color="error"
              variant="subtle"
              icon="i-lucide-triangle-alert"
              title="Could not load webhook settings"
              :description="getErrorMessage(webhookLoadError)"
            />
            <UButton
              label="Retry"
              icon="i-lucide-refresh-cw"
              color="neutral"
              variant="outline"
              :loading="webhookFetching"
              @click="() => { void refetchWebhook() }"
            />
          </div>

          <UForm
            v-else
            :state="formState"
            :schema="webhookUpdateSchema"
            :disabled="savingWebhook"
            class="space-y-4"
            @submit="onSubmit"
          >
            <UFormField
              label="Webhook URL"
              name="url"
              description="HTTP or HTTPS URL, up to 2048 characters. Leave empty and save to remove the URL. Changes apply to future alerts."
            >
              <UInput
                id="webhook-url"
                v-model="formState.url"
                :type="showUrl ? 'text' : 'password'"
                placeholder="https://hooks.example.com/perch"
                autocomplete="off"
                :ui="{ trailing: 'pe-1' }"
                class="w-full"
              >
                <template #trailing>
                  <UButton
                    color="neutral"
                    variant="link"
                    size="sm"
                    :icon="showUrl ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                    :aria-label="showUrl ? 'Hide webhook URL' : 'Show webhook URL'"
                    :aria-pressed="showUrl"
                    aria-controls="webhook-url"
                    @click="showUrl = !showUrl"
                  />
                </template>
              </UInput>
            </UFormField>

            <div class="flex flex-wrap items-center justify-between gap-3">
              <p class="text-xs text-muted">
                One attempt, 5-second timeout, no retries. The URL is masked and never logged.
                <span v-if="webhook">
                  Last updated {{ formatDateTime(webhook.updatedAt) }}.
                </span>
              </p>
              <UButton
                type="submit"
                label="Save"
                icon="i-lucide-save"
                :loading="savingWebhook"
                :disabled="!urlChanged"
              />
            </div>
          </UForm>

          <div
            v-if="webhook && !webhookPending && !webhookError"
            class="mt-4 border-t border-default pt-4"
          >
            <USwitch
              :model-value="webhookEnabled"
              :disabled="!webhook.url || toggling || savingWebhook"
              :loading="toggling"
              label="Webhook delivery"
              :description="switchDescription"
              @update:model-value="(value) => { void toggleWebhook(Boolean(value)) }"
            />
          </div>
        </UCard>

        <UCard :ui="{ body: 'p-0 sm:p-0' }">
          <template #header>
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 class="font-semibold text-highlighted">Recent deliveries</h2>
                <p class="mt-1 text-sm text-muted">
                  Latest 200 attempts, newest first. Refreshes every 30 seconds.
                </p>
              </div>
              <UButton
                label="Refresh"
                icon="i-lucide-refresh-cw"
                color="neutral"
                variant="outline"
                size="sm"
                :loading="deliveriesFetching"
                @click="() => { void refetchDeliveries() }"
              />
            </div>
          </template>

          <div v-if="deliveriesPending" class="space-y-3 p-4">
            <USkeleton class="h-8 w-full" />
            <USkeleton v-for="row in 5" :key="row" class="h-10 w-full" />
          </div>

          <div v-else-if="deliveriesError" class="space-y-3 p-4">
            <UAlert
              color="error"
              variant="subtle"
              icon="i-lucide-triangle-alert"
              title="Could not load deliveries"
              :description="getErrorMessage(deliveriesLoadError)"
            />
            <UButton
              label="Retry"
              icon="i-lucide-refresh-cw"
              color="neutral"
              variant="outline"
              :loading="deliveriesFetching"
              @click="() => { void refetchDeliveries() }"
            />
          </div>

          <div v-else-if="deliveryRows.length === 0" class="p-6">
            <UEmpty
              icon="i-lucide-webhook"
              title="No deliveries yet"
              description="Attempts are recorded here after a configured webhook is triggered by a down or recovery transition."
            />
          </div>

          <template v-else>
            <div class="flex flex-col gap-3 border-b border-default p-4 sm:flex-row sm:items-center">
              <UInput
                v-model="search"
                leading-icon="i-lucide-search"
                placeholder="Search monitor name or URL"
                class="w-full sm:max-w-xs"
              />
              <USelect
                v-model="eventFilter"
                :items="eventOptions"
                class="w-full sm:w-36"
              />
              <USelect
                v-model="outcomeFilter"
                :items="outcomeOptions"
                class="w-full sm:w-36"
              />
              <UButton
                v-if="hasFilters"
                label="Clear filters"
                icon="i-lucide-x"
                color="neutral"
                variant="ghost"
                class="self-start sm:self-auto"
                @click="resetFilters"
              />
            </div>

            <div v-if="filteredDeliveries.length === 0" class="p-6">
              <UEmpty
                icon="i-lucide-search-x"
                title="No deliveries match your filters"
                description="Try a different search term or clear the filters."
              >
                <template #actions>
                  <UButton
                    label="Clear filters"
                    icon="i-lucide-x"
                    color="neutral"
                    variant="outline"
                    @click="resetFilters"
                  />
                </template>
              </UEmpty>
            </div>

            <template v-else>
              <UTable
                v-model:pagination="pagination"
                :data="filteredDeliveries"
                :columns="columns"
                :pagination-options="paginationOptions"
              >
                <template #attemptedAt-cell="{ row }">
                  <span class="whitespace-nowrap text-sm">
                    {{ formatDateTime(row.original.attemptedAt) }}
                  </span>
                </template>

                <template #event-cell="{ row }">
                  <UBadge
                    :label="row.original.event === 'down' ? 'Down' : 'Up'"
                    :color="row.original.event === 'down' ? 'error' : 'success'"
                    variant="subtle"
                    size="sm"
                  />
                </template>

                <template #monitor-cell="{ row }">
                  <div class="space-y-0.5">
                    <p class="font-medium text-highlighted">{{ row.original.monitor.name }}</p>
                    <p class="max-w-64 truncate text-xs text-muted">
                      {{ row.original.monitor.url }}
                    </p>
                  </div>
                </template>

                <template #outcome-cell="{ row }">
                  <UBadge
                    :label="row.original.outcome === 'delivered' ? 'Delivered' : 'Failed'"
                    :color="row.original.outcome === 'delivered' ? 'success' : 'error'"
                    variant="subtle"
                    size="sm"
                  />
                </template>

                <template #httpStatus-cell="{ row }">
                  {{ row.original.httpStatus ?? '—' }}
                </template>

                <template #durationMs-cell="{ row }">
                  {{ row.original.durationMs }} ms
                </template>

                <template #actions-cell="{ row }">
                  <div class="flex justify-end">
                    <UButton
                      label="View"
                      color="neutral"
                      variant="ghost"
                      size="sm"
                      @click="openDelivery(row.original.id)"
                    />
                  </div>
                </template>
              </UTable>

              <div
                class="flex flex-wrap items-center justify-between gap-3 border-t border-default px-4 py-3"
              >
                <p class="text-sm text-muted">
                  Showing {{ rangeStart }}–{{ rangeEnd }} of {{ filteredDeliveries.length }}
                </p>
                <UPagination
                  :page="pagination.pageIndex + 1"
                  :items-per-page="pagination.pageSize"
                  :total="filteredDeliveries.length"
                  @update:page="setPage"
                />
              </div>
            </template>
          </template>
        </UCard>

        <USlideover
          v-model:open="detailOpen"
          title="Delivery details"
          :description="delivery
            ? `${delivery.monitor.name} · ${delivery.event === 'down' ? 'Down' : 'Up'}`
            : undefined"
          :ui="{ footer: 'justify-end' }"
        >
          <template #body>
            <div v-if="deliveryPending" class="space-y-4">
              <USkeleton class="h-6 w-48" />
              <USkeleton v-for="row in 4" :key="row" class="h-10 w-full" />
              <USkeleton class="h-48 w-full" />
            </div>

            <div v-else-if="deliveryError" class="space-y-3">
              <UAlert
                color="error"
                variant="subtle"
                icon="i-lucide-triangle-alert"
                title="Could not load delivery"
                :description="getErrorMessage(deliveryLoadError)"
              />
              <UButton
                label="Retry"
                icon="i-lucide-refresh-cw"
                color="neutral"
                variant="outline"
                :loading="deliveryFetching"
                @click="() => { void refetchDelivery() }"
              />
            </div>

            <div v-else-if="delivery" class="space-y-6">
              <dl class="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt class="text-muted">Monitor</dt>
                  <dd class="mt-1 font-medium text-highlighted">{{ delivery.monitor.name }}</dd>
                  <dd class="truncate text-xs text-muted">{{ delivery.monitor.url }}</dd>
                </div>
                <div>
                  <dt class="text-muted">Event</dt>
                  <dd class="mt-1">
                    <UBadge
                      :label="delivery.event === 'down' ? 'Down' : 'Up'"
                      :color="delivery.event === 'down' ? 'error' : 'success'"
                      variant="subtle"
                      size="sm"
                    />
                  </dd>
                </div>
                <div>
                  <dt class="text-muted">Result</dt>
                  <dd class="mt-1">
                    <UBadge
                      :label="delivery.outcome === 'delivered' ? 'Delivered' : 'Failed'"
                      :color="delivery.outcome === 'delivered' ? 'success' : 'error'"
                      variant="subtle"
                      size="sm"
                    />
                  </dd>
                </div>
                <div>
                  <dt class="text-muted">Attempted</dt>
                  <dd class="mt-1 text-highlighted">{{ formatDateTime(delivery.attemptedAt) }}</dd>
                </div>
                <div>
                  <dt class="text-muted">HTTP status</dt>
                  <dd class="mt-1 text-highlighted">{{ delivery.httpStatus ?? '—' }}</dd>
                </div>
                <div>
                  <dt class="text-muted">Duration</dt>
                  <dd class="mt-1 text-highlighted">{{ delivery.durationMs }} ms</dd>
                </div>
              </dl>

              <UAlert
                v-if="delivery.error"
                color="error"
                variant="subtle"
                icon="i-lucide-triangle-alert"
                title="Failure reason"
                :description="delivery.error"
              />

              <div class="space-y-3">
                <div class="flex items-center justify-between gap-3">
                  <h3 class="text-sm font-medium text-highlighted">Payload</h3>
                  <UButton
                    label="Copy"
                    icon="i-lucide-copy"
                    color="neutral"
                    variant="outline"
                    size="sm"
                    @click="copyPayload"
                  />
                </div>
                <pre
                  class="overflow-x-auto rounded-lg border border-default bg-elevated p-3 text-xs text-highlighted"
                >{{ prettyPayload }}</pre>
              </div>

              <p class="text-xs text-muted">
                The webhook destination URL and response body are not stored or shown here.
              </p>
            </div>
          </template>

          <template #footer="{ close }">
            <UButton label="Close" color="neutral" variant="outline" @click="close" />
          </template>
        </USlideover>
      </div>
    </template>
  </UDashboardPanel>
</template>
