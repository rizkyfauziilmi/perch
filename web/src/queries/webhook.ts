import type { WebhookUpdateInput } from '@perch/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import {
  getWebhook,
  getWebhookDelivery,
  listWebhookDeliveries,
  updateWebhook,
} from '@/api/webhook'

export const webhookKeys = {
  all: ['webhook'] as const,
  deliveries: () => [...webhookKeys.all, 'deliveries'] as const,
  delivery: (id: number) => [...webhookKeys.all, 'deliveries', id] as const,
}

export function useWebhook() {
  return useQuery({
    queryKey: webhookKeys.all,
    queryFn: getWebhook,
    refetchOnWindowFocus: false,
  })
}

export function useUpdateWebhook() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: WebhookUpdateInput) => updateWebhook(input),
    onSuccess: (webhook) => {
      queryClient.setQueryData(webhookKeys.all, webhook)
    },
  })
}

export function useWebhookDeliveries() {
  return useQuery({
    queryKey: webhookKeys.deliveries(),
    queryFn: listWebhookDeliveries,
    refetchInterval: 30_000,
  })
}

export function useWebhookDelivery(id: MaybeRefOrGetter<number | null>) {
  const deliveryId = computed(() => toValue(id))
  return useQuery({
    queryKey: computed(() => webhookKeys.delivery(deliveryId.value ?? 0)),
    queryFn: () => {
      if (deliveryId.value === null) {
        throw new Error('No delivery selected')
      }
      return getWebhookDelivery(deliveryId.value)
    },
    enabled: computed(() => deliveryId.value !== null),
    refetchOnWindowFocus: false,
  })
}
