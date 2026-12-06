import {
  CalendarAuthorizationRevokedError,
  CalendarProviderUnavailableError,
} from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';

interface GoogleErrorShape {
  code?: number | string;
  status?: number;
  message?: string;
  response?: {
    status?: number;
    data?: {
      error?: string | { errors?: { reason?: string }[]; message?: string };
      error_description?: string;
    };
  };
  errors?: { reason?: string }[];
}

const asShape = (error: unknown): GoogleErrorShape =>
  typeof error === 'object' && error !== null
    ? (error as GoogleErrorShape)
    : {};

export function googleErrorStatus(error: unknown): number | null {
  const shape = asShape(error);
  const status = shape.response?.status ?? shape.status;
  if (typeof status === 'number') return status;
  const code = typeof shape.code === 'string' ? Number(shape.code) : shape.code;
  return typeof code === 'number' && Number.isInteger(code) ? code : null;
}

function googleErrorReasons(error: unknown): string[] {
  const shape = asShape(error);
  const body = shape.response?.data?.error;
  const nested = typeof body === 'object' && body ? (body.errors ?? []) : [];
  return [...nested, ...(shape.errors ?? [])]
    .map((item) => item.reason)
    .filter((reason): reason is string => typeof reason === 'string');
}

// Token refresh failures come as an OAuth error body, not as a calendar error.
function isInvalidGrant(error: unknown): boolean {
  const shape = asShape(error);
  const body = shape.response?.data?.error;
  return (
    body === 'invalid_grant' ||
    (typeof shape.message === 'string' &&
      shape.message.includes('invalid_grant'))
  );
}

export const isGoogleEventAlreadyExists = (error: unknown): boolean =>
  googleErrorStatus(error) === 409;

// 404 and 410 both mean the event is not there (never created, or deleted).
export const isGoogleEventMissing = (error: unknown): boolean => {
  const status = googleErrorStatus(error);
  return status === 404 || status === 410;
};

// Splits provider failures into the two things the worker can do about them:
// the saved access is gone (stop and ask the owner to reconnect) or anything
// else (try again later with backoff).
export function mapGoogleError(
  error: unknown,
): CalendarAuthorizationRevokedError | CalendarProviderUnavailableError {
  if (
    error instanceof CalendarAuthorizationRevokedError ||
    error instanceof CalendarProviderUnavailableError
  ) {
    return error;
  }

  const status = googleErrorStatus(error);
  const reasons = googleErrorReasons(error);

  if (isInvalidGrant(error) || status === 401) {
    return new CalendarAuthorizationRevokedError();
  }
  if (status === 403 && reasons.includes('insufficientPermissions')) {
    return new CalendarAuthorizationRevokedError();
  }

  const reason = [status !== null ? `http_${status}` : 'network', ...reasons]
    .join(':')
    .slice(0, 120);
  return new CalendarProviderUnavailableError(reason);
}
