import { CalendarConnection } from '../entities/calendar-connection.entity';
import { SealedCredential } from '../value-objects/sealed-credential.vo';

export interface CompletedCalendarAuthorization {
  accountEmail: string;
  credential: SealedCredential;
}

export interface CalendarAuthorizationPort {
  consentUrl(input: { state: string; codeChallenge: string }): string;
  // Exchanges the one-time code for a credential. Throws when the user did not
  // grant calendar access or the provider returned no refresh token.
  completeAuthorization(input: {
    code: string;
    codeVerifier: string;
    tenantId: string;
    professionalId: string;
  }): Promise<CompletedCalendarAuthorization>;
  // Best effort: a failed revoke must never block disconnecting.
  revoke(connection: CalendarConnection): Promise<void>;
}

export const CALENDAR_AUTHORIZATION_PORT = 'CalendarAuthorizationPort';
