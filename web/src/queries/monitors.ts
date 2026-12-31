import type { MonitorInput, MonitorUpdateInput } from '@perch/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import {
  createMonitor,
  deleteMonitor,
  getMonitor,
  listMonitors,
  updateMonitor,
} from '@/api/monitors'

export const monitorKeys = {
  all: ['monitors'] as const,
  list: () => [...monitorKeys.all, 'list'] as const,
  detail: (id: number) => [...monitorKeys.all, 'detail', id] as const,
}

export function useMonitors() {
  return useQuery({
    queryKey: monitorKeys.list(),
    queryFn: listMonitors,
    refetchInterval: 30_000,
  })
}

export function useMonitor(
  id: MaybeRefOrGetter<number>,
  options: {
    enabled?: MaybeRefOrGetter<boolean>
    refetchInterval?: number | false
  } = {},
) {
  return useQuery({
    queryKey: computed(() => monitorKeys.detail(toValue(id))),
    queryFn: () => getMonitor(toValue(id)),
    refetchInterval: options.refetchInterval ?? 30_000,
    enabled: computed(() => toValue(options.enabled) ?? true),
  })
}

export function useCreateMonitor() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: MonitorInput) => createMonitor(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: monitorKeys.list() })
    },
  })
}

export function useUpdateMonitor() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: MonitorUpdateInput }) =>
      updateMonitor(id, input),
    onSuccess: (_monitor, { id }) => {
      void queryClient.invalidateQueries({ queryKey: monitorKeys.list() })
      void queryClient.invalidateQueries({ queryKey: monitorKeys.detail(id) })
    },
  })
}

export function useDeleteMonitor() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => deleteMonitor(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: monitorKeys.detail(id) })
      void queryClient.invalidateQueries({ queryKey: monitorKeys.list() })
    },
  })
}
