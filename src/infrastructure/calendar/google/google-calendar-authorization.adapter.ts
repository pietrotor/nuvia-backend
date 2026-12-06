import { Injectable } from '@nestjs/common';
import { CodeChallengeMethod } from 'google-auth-library';

import {
  CalendarAuthorizationInvalidError,
  CalendarRefreshTokenMissingError,
  CalendarScopeNotGrantedError,
} from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';
import { CalendarConnection } from '@domain/calendar-sync/entities/calendar-connection.entity';
import {
  CalendarAuthorizationPort,
  CompletedCalendarAuthorization,
} from '@domain/calendar-sync/ports/calendar-authorization.port';

import { AesGcmCredentialCipher } from '../../crypto/aes-gcm-credential-cipher';
import {
  GOOGLE_CALENDAR_EVENTS_SCOPE,
  GoogleOAuthClientFactory,
} from './google-oauth-client.factory';

export const credentialAssociatedData = (
  tenantId: string,
  professionalId: string,
): string => `${tenantId}:${professionalId}`;

@Injectable()
export class GoogleCalendarAuthorizationAdapter
  implements CalendarAuthorizationPort
{
  constructor(
    private readonly clients: GoogleOAuthClientFactory,
    private readonly cipher: AesGcmCredentialCipher,
  ) {}

  consentUrl(input: { state: string; codeChallenge: string }): string {
    return this.clients.create().generateAuthUrl({
      // offline + consent make Google return a refresh token every time, also
      // when the person had already authorized the app before.
      access_type: 'offline',
      prompt: 'consent',
      scope: [GOOGLE_CALENDAR_EVENTS_SCOPE, 'openid', 'email'],
      state: input.state,
      code_challenge: input.codeChallenge,
      code_challenge_method: CodeChallengeMethod.S256,
    });
  }

  async completeAuthorization(input: {
    code: string;
    codeVerifier: string;
    tenantId: string;
    professionalId: string;
  }): Promise<CompletedCalendarAuthorization> {
    const client = this.clients.create();

    let tokens;
    try {
      ({ tokens } = await client.getToken({
        code: input.code,
        codeVerifier: input.codeVerifier,
      }));
    } catch {
      throw new CalendarAuthorizationInvalidError();
    }

    // People can untick the calendar box on Google's consent screen.
    const granted = (tokens.scope ?? '').split(' ');
    if (!granted.includes(GOOGLE_CALENDAR_EVENTS_SCOPE)) {
      throw new CalendarScopeNotGrantedError();
    }
    if (!tokens.refresh_token) throw new CalendarRefreshTokenMissingError();
    if (!tokens.id_token) throw new CalendarAuthorizationInvalidError();

    let accountEmail: string | undefined;
    try {
      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token,
        audience: this.clients.clientId,
      });
      accountEmail = ticket.getPayload()?.email;
    } catch {
      throw new CalendarAuthorizationInvalidError();
    }
    if (!accountEmail) throw new CalendarAuthorizationInvalidError();

    return {
      accountEmail,
      credential: this.cipher.seal(
        tokens.refresh_token,
        credentialAssociatedData(input.tenantId, input.professionalId),
      ),
    };
  }

  async revoke(connection: CalendarConnection): Promise<void> {
    try {
      const refreshToken = this.cipher.open(
        connection.credential,
        credentialAssociatedData(
          connection.tenantId,
          connection.professionalId,
        ),
      );
      await this.clients.create().revokeToken(refreshToken);
    } catch {
      // Best effort: disconnecting must work even when Google already forgot us.
    }
  }
}
