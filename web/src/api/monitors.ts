import { apiFetch } from './client'

export type MonitorStatus = 'pending' | 'up' | 'down'

export interface Monitor {
  id: number
  name: string
  url: string
  enabled: boolean
  status: MonitorStatus
  consecutiveFailures: number
  lastCheckedAt: string | null
  downSince: string | null
  lastLatencyMs: number | null
  uptime24h: number | null
  uptime7d: number | null
  createdAt: string
  updatedAt: string
}

export interface Check {
  id: number
  ok: boolean
  statusCode: number | null
  latencyMs: number | null
  error: string | null
  checkedAt: string
}

export interface MonitorDetail extends Monitor {
  checks: Check[]
}

export interface MonitorInput {
  name: string
  url: string
  enabled: boolean
}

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

export function updateMonitor(id: number, input: Partial<MonitorInput>): Promise<Monitor> {
  return apiFetch<Monitor>(`/api/monitors/${id}`, {
    method: 'PATCH',
    body: input,
  })
}

export function deleteMonitor(id: number): Promise<void> {
  return apiFetch<void>(`/api/monitors/${id}`, {
    method: 'DELETE',
  })
}
