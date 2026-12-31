export const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEK_MS = 7 * DAY_MS;

export function computeUptime(ok: number, total: number): number | null {
  if (total === 0) {
    return null;
  }
  return Math.round((ok / total) * 1000) / 10;
}
