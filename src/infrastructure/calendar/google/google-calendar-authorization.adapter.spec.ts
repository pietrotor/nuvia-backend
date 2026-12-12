import { randomBytes } from 'crypto';

import { ConfigService } from '@nestjs/config';

import {
  CalendarAuthorizationInvalidError,
  CalendarRefreshTokenMissingError,
  CalendarScopeNotGrantedError,
} from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';

import { AesGcmCredentialCipher } from '../../crypto/aes-gcm-credential-cipher';
import { GoogleCalendarAuthorizationAdapter } from './google-calendar-authorization.adapter';
import {
  GOOGLE_CALENDAR_EVENTS_SCOPE,
  GoogleOAuthClientFactory,
} from './google-oauth-client.factory';

const config = new ConfigService({
  GOOGLE_OAUTH_CLIENT_ID: 'client-id',
  GOOGLE_OAUTH_CLIENT_SECRET: 'client-secret',
  GOOGLE_OAUTH_REDIRECT_URI: 'https://api.test/callback',
  CALENDAR_CREDENTIALS_KEY: randomBytes(32).toString('base64'),
});

interface FakeOAuthClient {
  getToken: jest.Mock;
  verifyIdToken: jest.Mock;
  revokeToken: jest.Mock;
}

const build = (client: FakeOAuthClient) => {
  const factory = new GoogleOAuthClientFactory(config);
  jest.spyOn(factory, 'create').mockReturnValue(client as never);
  const cipher = new AesGcmCredentialCipher(config);
  return {
    adapter: new GoogleCalendarAuthorizationAdapter(factory, cipher),
    cipher,
  };
};

const grant = (overrides: Record<string, unknown> = {}) => ({
  tokens: {
    refresh_token: 'refresh-token',
    id_token: 'id-token',
    scope: `openid email ${GOOGLE_CALENDAR_EVENTS_SCOPE}`,
    ...overrides,
  },
});

const input = {
  code: 'code',
  codeVerifier: 'verifier',
  tenantId: 'tenant-1',
  professionalId: 'pro-1',
};

describe('GoogleCalendarAuthorizationAdapter', () => {
  let client: FakeOAuthClient;

  beforeEach(() => {
    client = {
      getToken: jest.fn().mockResolvedValue(grant()),
      verifyIdToken: jest.fn().mockResolvedValue({
        getPayload: () => ({ email: 'doctor@gmail.com' }),
      }),
      revokeToken: jest.fn().mockResolvedValue({}),
    };
  });

  it('builds a consent url that asks for offline access and a fresh consent', () => {
    const factory = new GoogleOAuthClientFactory(config);
    const adapter = new GoogleCalendarAuthorizationAdapter(
      factory,
      new AesGcmCredentialCipher(config),
    );

    const url = new URL(
      adapter.consentUrl({ state: 'state-1', codeChallenge: 'challenge-1' }),
    );

    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toBe('consent');
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.get('code_challenge')).toBe('challenge-1');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('scope')).toContain(
      GOOGLE_CALENDAR_EVENTS_SCOPE,
    );
  });

  it('returns the account email and seals the refresh token for its owner', async () => {
    const { adapter, cipher } = build(client);

    const result = await adapter.completeAuthorization(input);

    expect(result.accountEmail).toBe('doctor@gmail.com');
    expect(result.credential.ciphertext).not.toContain('refresh-token');
    expect(cipher.open(result.credential, 'tenant-1:pro-1')).toBe(
      'refresh-token',
    );
  });

  it('sends the PKCE verifier when it exchanges the code', async () => {
    const { adapter } = build(client);

    await adapter.completeAuthorization(input);

    expect(client.getToken).toHaveBeenCalledWith({
      code: 'code',
      codeVerifier: 'verifier',
    });
  });

  it('rejects a grant without calendar access', async () => {
    client.getToken.mockResolvedValue(grant({ scope: 'openid email' }));
    const { adapter } = build(client);

    await expect(adapter.completeAuthorization(input)).rejects.toBeInstanceOf(
      CalendarScopeNotGrantedError,
    );
  });

  it('rejects a grant without a refresh token', async () => {
    client.getToken.mockResolvedValue(grant({ refresh_token: undefined }));
    const { adapter } = build(client);

    await expect(adapter.completeAuthorization(input)).rejects.toBeInstanceOf(
      CalendarRefreshTokenMissingError,
    );
  });

  it('rejects a code Google refuses to exchange', async () => {
    client.getToken.mockRejectedValue(new Error('invalid_grant'));
    const { adapter } = build(client);

    await expect(adapter.completeAuthorization(input)).rejects.toBeInstanceOf(
      CalendarAuthorizationInvalidError,
    );
  });

  it('rejects an identity token that does not verify', async () => {
    client.verifyIdToken.mockRejectedValue(new Error('bad audience'));
    const { adapter } = build(client);

    await expect(adapter.completeAuthorization(input)).rejects.toBeInstanceOf(
      CalendarAuthorizationInvalidError,
    );
  });

  it('revokes the saved refresh token at Google', async () => {
    const { adapter, cipher } = build(client);
    const sealed = cipher.seal('refresh-token', 'tenant-1:pro-1');

    await adapter.revoke({
      tenantId: 'tenant-1',
      professionalId: 'pro-1',
      credential: sealed,
    } as never);

    expect(client.revokeToken).toHaveBeenCalledWith('refresh-token');
  });

  it('does not fail the disconnect when Google refuses the revoke', async () => {
    client.revokeToken.mockRejectedValue(new Error('already revoked'));
    const { adapter, cipher } = build(client);
    const sealed = cipher.seal('refresh-token', 'tenant-1:pro-1');

    await expect(
      adapter.revoke({
        tenantId: 'tenant-1',
        professionalId: 'pro-1',
        credential: sealed,
      } as never),
    ).resolves.toBeUndefined();
  });
});
