import {
  CalendarAuthorizationRevokedError,
  CalendarProviderUnavailableError,
} from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';

import {
  googleErrorStatus,
  isGoogleEventAlreadyExists,
  isGoogleEventMissing,
  mapGoogleError,
} from './google-calendar-error.mapper';

const httpError = (status: number, reasons: string[] = []) => ({
  code: status,
  response: {
    status,
    data: { error: { errors: reasons.map((reason) => ({ reason })) } },
  },
});

describe('mapGoogleError', () => {
  it('asks for a new consent when Google reports invalid_grant', () => {
    const error = {
      message: 'invalid_grant',
      response: { status: 400, data: { error: 'invalid_grant' } },
    };

    expect(mapGoogleError(error)).toBeInstanceOf(
      CalendarAuthorizationRevokedError,
    );
  });

  it('asks for a new consent on 401', () => {
    expect(mapGoogleError(httpError(401))).toBeInstanceOf(
      CalendarAuthorizationRevokedError,
    );
  });

  it('asks for a new consent when the calendar permission is gone', () => {
    expect(
      mapGoogleError(httpError(403, ['insufficientPermissions'])),
    ).toBeInstanceOf(CalendarAuthorizationRevokedError);
  });

  it.each([
    ['rate limited', httpError(429)],
    ['quota 403', httpError(403, ['rateLimitExceeded'])],
    ['server error', httpError(503)],
    ['network failure', new Error('socket hang up')],
  ])('retries later on %s', (_label, error) => {
    expect(mapGoogleError(error)).toBeInstanceOf(
      CalendarProviderUnavailableError,
    );
  });

  it('keeps the HTTP status and reason for the logs', () => {
    const mapped = mapGoogleError(httpError(403, ['rateLimitExceeded']));

    expect(mapped.params.reason).toBe('http_403:rateLimitExceeded');
  });

  it('returns a domain error as it is', () => {
    const revoked = new CalendarAuthorizationRevokedError();

    expect(mapGoogleError(revoked)).toBe(revoked);
  });
});

describe('Google status helpers', () => {
  it('reads the status from the response or the numeric code', () => {
    expect(googleErrorStatus(httpError(404))).toBe(404);
    expect(googleErrorStatus({ code: '409' })).toBe(409);
    expect(googleErrorStatus(new Error('x'))).toBeNull();
  });

  it('recognizes an event that already exists', () => {
    expect(isGoogleEventAlreadyExists(httpError(409))).toBe(true);
    expect(isGoogleEventAlreadyExists(httpError(404))).toBe(false);
  });

  it('treats 404 and 410 as a missing event', () => {
    expect(isGoogleEventMissing(httpError(404))).toBe(true);
    expect(isGoogleEventMissing(httpError(410))).toBe(true);
    expect(isGoogleEventMissing(httpError(500))).toBe(false);
  });
});
