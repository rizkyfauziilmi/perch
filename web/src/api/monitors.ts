import type {
  Monitor,
  MonitorDetail,
  MonitorInput,
  MonitorUpdateInput,
} from '@perch/shared'
import { apiFetch } from './client'

export function listMonitors(): Promise<Monitor[]> {
  return apiFetch<Monitor[]>('/api/monitors')
}

export function getMonitor(id: number): Promise<MonitorDetail> {
  return apiFetch<MonitorDetail>(`/api/monitors/${id}`)
}

export function createMonitor(input: MonitorInput): Promise<Monitor> {
  return apiFetch<Monitor>('/api/monitors', {
    method: 'POST',
    body: input,
  })
}

export function updateMonitor(
  id: number,
  input: MonitorUpdateInput,
): Promise<Monitor> {
  return apiFetch<Monitor>(`/api/monitors/${id}`, {
    method: 'PATCH',
    body: input,
  })
}

export function deleteMonitor(id: number): Promise<void> {
  return apiFetch<void>(`/api/monitors/${id}`, {
    method: 'DELETE',
    body: {},
  })
}
