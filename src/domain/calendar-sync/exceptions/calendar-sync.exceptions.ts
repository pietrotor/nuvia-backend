import {
  InternalError,
  NotFoundError,
  ValidationError,
} from '@domain/common/exceptions/domain.exception';
import { ErrorCode } from '@domain/common/exceptions/error-code';

export class CalendarConnectionNotFoundError extends NotFoundError {
  constructor(professionalId: string) {
    super(ErrorCode.CALENDAR_CONNECTION_NOT_FOUND, { id: professionalId });
  }
}

export class CalendarAuthorizationInvalidError extends ValidationError {
  constructor() {
    super(ErrorCode.CALENDAR_AUTHORIZATION_INVALID);
  }
}

export class CalendarScopeNotGrantedError extends ValidationError {
  constructor() {
    super(ErrorCode.CALENDAR_SCOPE_NOT_GRANTED);
  }
}

export class CalendarRefreshTokenMissingError extends ValidationError {
  constructor() {
    super(ErrorCode.CALENDAR_REFRESH_TOKEN_MISSING);
  }
}

export class CalendarNotConfiguredError extends InternalError {
  constructor(setting: string) {
    super(ErrorCode.CALENDAR_NOT_CONFIGURED, { setting });
  }
}

// The provider no longer accepts the stored credential: retrying cannot help,
// only a new consent can.
export class CalendarAuthorizationRevokedError extends InternalError {
  constructor() {
    super(ErrorCode.CALENDAR_AUTHORIZATION_REVOKED);
  }
}

// Rate limit, outage or any other failure worth retrying later.
export class CalendarProviderUnavailableError extends InternalError {
  constructor(reason: string) {
    super(ErrorCode.CALENDAR_PROVIDER_UNAVAILABLE, { reason });
  }
}
