import {
  CALENDAR_SYNC_BACKOFF_BASE_MS,
  CALENDAR_SYNC_BACKOFF_MAX_MS,
  calendarSyncBackoffMs,
} from './calendar-sync-limits';

describe('calendarSyncBackoffMs', () => {
  it('starts at the base delay on the first failure', () => {
    expect(calendarSyncBackoffMs(1)).toBe(CALENDAR_SYNC_BACKOFF_BASE_MS);
  });

  it('doubles the delay on each further failure', () => {
    expect(calendarSyncBackoffMs(2)).toBe(CALENDAR_SYNC_BACKOFF_BASE_MS * 2);
    expect(calendarSyncBackoffMs(3)).toBe(CALENDAR_SYNC_BACKOFF_BASE_MS * 4);
  });

  it('never exceeds the ceiling', () => {
    expect(calendarSyncBackoffMs(40)).toBe(CALENDAR_SYNC_BACKOFF_MAX_MS);
  });
});
