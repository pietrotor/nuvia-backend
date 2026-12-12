export const CALENDAR_SYNC_BATCH_SIZE = 40;
// One tenant cannot take the whole pass; a busy clinic waits its turn.
export const CALENDAR_SYNC_PER_TENANT_CAP = 5;
export const CALENDAR_SYNC_LEASE_MS = 2 * 60 * 1000;
export const CALENDAR_SYNC_BACKOFF_BASE_MS = 30 * 1000;
export const CALENDAR_SYNC_BACKOFF_MAX_MS = 6 * 60 * 60 * 1000;
// Appointments starting inside this window are synced when a calendar connects.
export const CALENDAR_BACKFILL_WINDOW_DAYS = 90;

// Exponential backoff with a ceiling: 30s, 1m, 2m, ... capped at 6 hours.
export function calendarSyncBackoffMs(attemptCount: number): number {
  const exponent = Math.max(0, attemptCount - 1);
  return Math.min(
    CALENDAR_SYNC_BACKOFF_BASE_MS * 2 ** exponent,
    CALENDAR_SYNC_BACKOFF_MAX_MS,
  );
}

export const CALENDAR_FALLBACK_TIMEZONE = 'America/La_Paz';
