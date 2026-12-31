const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'medium',
})

export function formatUptime(value: number | null): string {
  return value === null ? '—' : `${value.toFixed(1)}%`
}

export function formatLatency(value: number | null): string {
  return value === null ? '—' : `${value} ms`
}

export function formatDateTime(value: string | null): string {
  if (!value) {
    return '—'
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : dateTimeFormatter.format(date)
}

export function formatDuration(since: string): string {
  const started = new Date(since).getTime()
  if (Number.isNaN(started)) {
    return ''
  }
  const minutes = Math.max(0, Math.floor((Date.now() - started) / 60_000))
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const remainingMinutes = minutes % 60

  if (days > 0) {
    return `${days}d ${hours}h`
  }
  if (hours > 0) {
    return `${hours}h ${remainingMinutes}m`
  }
  return `${remainingMinutes}m`
}
