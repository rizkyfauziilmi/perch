<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui/components/DropdownMenu.vue'
import type { TableColumn } from '@nuxt/ui/components/Table.vue'
import { useToast } from '@nuxt/ui/composables'
import { getPaginationRowModel } from '@tanstack/vue-table'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getErrorMessage } from '@/api/client'
import type { Monitor, MonitorStatus } from '@perch/shared'
import MonitorCreateModal from '@/components/MonitorCreateModal.vue'
import MonitorEditModal from '@/components/MonitorEditModal.vue'
import MonitorStatusBadge from '@/components/MonitorStatusBadge.vue'
import { useDeleteMonitor, useMonitors } from '@/queries/monitors'
import {
  formatDateTime,
  formatLatency,
  formatUptime,
} from '@/utils/format'

const columns: TableColumn<Monitor>[] = [
  { accessorKey: 'name', header: 'Monitor' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'lastLatencyMs', header: 'Last latency' },
  { accessorKey: 'uptime24h', header: '24h uptime' },
  { accessorKey: 'uptime7d', header: '7d uptime' },
  { accessorKey: 'lastCheckedAt', header: 'Last check' },
  { id: 'actions', header: '' },
]

const statusOptions: { label: string; value: 'all' | MonitorStatus }[] = [
  { label: 'All statuses', value: 'all' },
  { label: 'Up', value: 'up' },
  { label: 'Down', value: 'down' },
  { label: 'Pending', value: 'pending' },
]

const enabledOptions: { label: string; value: 'all' | 'enabled' | 'disabled' }[] = [
  { label: 'All states', value: 'all' },
  { label: 'Enabled', value: 'enabled' },
  { label: 'Disabled', value: 'disabled' },
]

function parseStatusQuery(value: unknown): MonitorStatus | null {
  return value === 'up' || value === 'down' || value === 'pending' ? value : null
}

const toast = useToast()
const route = useRoute()
const router = useRouter()
const {
  data,
  isPending,
  isError,
  isFetching,
  error,
  refetch,
} = useMonitors()
const { mutateAsync: deleteMonitor, isPending: isDeleting } = useDeleteMonitor()

const monitors = computed(() => data.value ?? [])
const createOpen = ref(false)
const search = ref('')
const statusFilter = ref<'all' | MonitorStatus>(parseStatusQuery(route.query.status) ?? 'all')
const enabledFilter = ref<'all' | 'enabled' | 'disabled'>('all')
const pagination = ref({ pageIndex: 0, pageSize: 10 })
const paginationOptions = { getPaginationRowModel: getPaginationRowModel() }

const filteredMonitors = computed(() => {
  const query = search.value.trim().toLowerCase()
  return monitors.value.filter((monitor) => {
    if (query && !`${monitor.name} ${monitor.url}`.toLowerCase().includes(query)) {
      return false
    }
    if (statusFilter.value !== 'all' && monitor.status !== statusFilter.value) {
      return false
    }
    if (enabledFilter.value === 'enabled' && !monitor.enabled) {
      return false
    }
    if (enabledFilter.value === 'disabled' && monitor.enabled) {
      return false
    }
    return true
  })
})

const hasFilters = computed(
  () =>
    search.value.trim() !== '' ||
    statusFilter.value !== 'all' ||
    enabledFilter.value !== 'all',
)

const rangeStart = computed(() =>
  filteredMonitors.value.length === 0
    ? 0
    : pagination.value.pageIndex * pagination.value.pageSize + 1,
)
const rangeEnd = computed(() =>
  Math.min(
    (pagination.value.pageIndex + 1) * pagination.value.pageSize,
    filteredMonitors.value.length,
  ),
)

watch(
  () => route.query.status,
  (value) => {
    const next = parseStatusQuery(value) ?? 'all'
    if (statusFilter.value !== next) {
      statusFilter.value = next
    }
  },
)

watch(statusFilter, (status) => {
  const current = parseStatusQuery(route.query.status) ?? 'all'
  if (current === status) {
    return
  }
  const query = { ...route.query }
  if (status === 'all') {
    delete query.status
  } else {
    query.status = status
  }
  void router.replace({ query })
})

watch([search, statusFilter, enabledFilter], () => {
  pagination.value = { ...pagination.value, pageIndex: 0 }
})

watch(
  () => filteredMonitors.value.length,
  (length) => {
    const lastPage = Math.max(0, Math.ceil(length / pagination.value.pageSize) - 1)
    if (pagination.value.pageIndex > lastPage) {
      pagination.value = { ...pagination.value, pageIndex: lastPage }
    }
  },
)

function resetFilters() {
  search.value = ''
  statusFilter.value = 'all'
  enabledFilter.value = 'all'
}

function setPage(page: number) {
  pagination.value = { ...pagination.value, pageIndex: page - 1 }
}

const deleteTarget = ref<Monitor | null>(null)
const deleteOpen = ref(false)
const editTarget = ref<Monitor | null>(null)
const editOpen = ref(false)

function askEdit(monitor: Monitor) {
  editTarget.value = monitor
  editOpen.value = true
}

function askDelete(monitor: Monitor) {
  deleteTarget.value = monitor
  deleteOpen.value = true
}

function actionItems(monitor: Monitor): DropdownMenuItem[][] {
  return [
    [
      {
        label: 'View',
        icon: 'i-lucide-eye',
        to: { name: 'monitor-detail', params: { id: monitor.id } },
      },
      {
        label: 'Edit',
        icon: 'i-lucide-pencil',
        onSelect: () => {
          askEdit(monitor)
        },
      },
      {
        label: 'Delete',
        icon: 'i-lucide-trash-2',
        color: 'error',
        onSelect: () => {
          askDelete(monitor)
        },
      },
    ],
  ]
}

async function confirmDelete() {
  const target = deleteTarget.value
  if (!target) {
    return
  }
  try {
    await deleteMonitor(target.id)
    deleteOpen.value = false
    toast.add({ title: 'Monitor deleted', description: target.name, color: 'success' })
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
      <UDashboardNavbar title="Monitors">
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
          HTTP and HTTPS endpoints, checked every 60 seconds. Status refreshes every 30 seconds.
        </p>

        <UCard v-if="isPending">
          <div class="space-y-4">
            <USkeleton class="h-6 w-48" />
            <USkeleton v-for="row in 4" :key="row" class="h-12 w-full" />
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
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
            <UInput
              v-model="search"
              leading-icon="i-lucide-search"
              placeholder="Search name or URL"
              class="w-full sm:max-w-xs"
            />
            <USelect
              v-model="statusFilter"
              :items="statusOptions"
              class="w-full sm:w-40"
            />
            <USelect
              v-model="enabledFilter"
              :items="enabledOptions"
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

          <UEmpty
            v-if="filteredMonitors.length === 0"
            icon="i-lucide-search-x"
            title="No monitors match your filters"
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

          <UCard v-else :ui="{ body: 'p-0 sm:p-0' }">
            <UTable
              v-model:pagination="pagination"
              :data="filteredMonitors"
              :columns="columns"
              :pagination-options="paginationOptions"
            >
              <template #name-cell="{ row }">
                <div class="space-y-0.5">
                  <div class="flex items-center gap-2">
                    <UButton
                      :to="{ name: 'monitor-detail', params: { id: row.original.id } }"
                      :label="row.original.name"
                      color="neutral"
                      variant="link"
                      class="p-0 font-medium"
                    />
                    <UBadge
                      v-if="!row.original.enabled"
                      label="Disabled"
                      color="neutral"
                      variant="outline"
                      size="sm"
                    />
                  </div>
                  <p class="max-w-64 truncate text-xs text-muted">{{ row.original.url }}</p>
                </div>
              </template>

              <template #status-cell="{ row }">
                <MonitorStatusBadge :status="row.original.status" />
              </template>

              <template #lastLatencyMs-cell="{ row }">
                {{ formatLatency(row.original.lastLatencyMs) }}
              </template>

              <template #uptime24h-cell="{ row }">
                {{ formatUptime(row.original.uptime24h) }}
              </template>

              <template #uptime7d-cell="{ row }">
                {{ formatUptime(row.original.uptime7d) }}
              </template>

              <template #lastCheckedAt-cell="{ row }">
                <span class="whitespace-nowrap text-sm">
                  {{ formatDateTime(row.original.lastCheckedAt) }}
                </span>
              </template>

              <template #actions-cell="{ row }">
                <div class="flex justify-end">
                  <UDropdownMenu :items="actionItems(row.original)" :ui="{ content: 'z-[60]' }">
                    <UButton
                      icon="i-lucide-ellipsis"
                      color="neutral"
                      variant="ghost"
                      aria-label="Monitor actions"
                    />
                  </UDropdownMenu>
                </div>
              </template>
            </UTable>

            <div
              class="flex flex-wrap items-center justify-between gap-3 border-t border-default px-4 py-3"
            >
              <p class="text-sm text-muted">
                Showing {{ rangeStart }}–{{ rangeEnd }} of {{ filteredMonitors.length }}
              </p>
              <UPagination
                :page="pagination.pageIndex + 1"
                :items-per-page="pagination.pageSize"
                :total="filteredMonitors.length"
                @update:page="setPage"
              />
            </div>
          </UCard>
        </template>

        <MonitorCreateModal v-model:open="createOpen" />
        <MonitorEditModal v-model:open="editOpen" :monitor="editTarget" />

        <UModal
          v-model:open="deleteOpen"
          title="Delete monitor"
          :description="deleteTarget ? `Delete “${deleteTarget.name}”?` : undefined"
        >
          <template #body>
            <p class="text-sm text-muted">
              This permanently deletes the monitor and all of its check history. This action cannot
              be undone.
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
      </div>
    </template>
  </UDashboardPanel>
</template>
