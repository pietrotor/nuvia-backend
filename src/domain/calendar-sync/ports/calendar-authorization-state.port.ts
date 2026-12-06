export interface CalendarAuthorizationStatePayload {
  tenantId: string;
  professionalId: string;
  userId: string | null;
}

export interface IssuedCalendarAuthorizationState {
  state: string;
  codeChallenge: string;
}

export interface ConsumedCalendarAuthorizationState
  extends CalendarAuthorizationStatePayload {
  codeVerifier: string;
}

// The OAuth callback is public and carries no session, so the tenant comes from
// this server-side record, never from the request. Each state works only once.
export interface CalendarAuthorizationStatePort {
  issue(
    payload: CalendarAuthorizationStatePayload,
  ): Promise<IssuedCalendarAuthorizationState>;
  consume(state: string): Promise<ConsumedCalendarAuthorizationState | null>;
}

export const CALENDAR_AUTHORIZATION_STATE_PORT =
  'CalendarAuthorizationStatePort';
