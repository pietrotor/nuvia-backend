import { randomBytes } from 'crypto';

import { ConfigService } from '@nestjs/config';

import { CalendarNotConfiguredError } from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';

import { AesGcmCredentialCipher } from './aes-gcm-credential-cipher';

const keyOf = () => randomBytes(32).toString('base64');

const cipherWith = (values: Record<string, string | undefined>) =>
  new AesGcmCredentialCipher({
    get: (name: string) => values[name],
  } as unknown as ConfigService);

describe('AesGcmCredentialCipher', () => {
  it('opens what it sealed', () => {
    const cipher = cipherWith({ CALENDAR_CREDENTIALS_KEY: keyOf() });

    const sealed = cipher.seal('refresh-token', 'tenant-a:professional-1');

    expect(cipher.open(sealed, 'tenant-a:professional-1')).toBe(
      'refresh-token',
    );
  });

  it('never stores the credential in clear', () => {
    const cipher = cipherWith({ CALENDAR_CREDENTIALS_KEY: keyOf() });

    const sealed = cipher.seal('refresh-token', 'tenant-a:professional-1');

    expect(sealed.ciphertext).not.toContain('refresh-token');
  });

  it('seals the same value differently each time', () => {
    const cipher = cipherWith({ CALENDAR_CREDENTIALS_KEY: keyOf() });

    expect(cipher.seal('token', 'a:b').ciphertext).not.toBe(
      cipher.seal('token', 'a:b').ciphertext,
    );
  });

  it('refuses to open a credential bound to another owner', () => {
    const cipher = cipherWith({ CALENDAR_CREDENTIALS_KEY: keyOf() });
    const sealed = cipher.seal('refresh-token', 'tenant-a:professional-1');

    expect(() => cipher.open(sealed, 'tenant-b:professional-1')).toThrow();
  });

  it('refuses a tampered ciphertext', () => {
    const cipher = cipherWith({ CALENDAR_CREDENTIALS_KEY: keyOf() });
    const sealed = cipher.seal('refresh-token', 'a:b');
    const bytes = Buffer.from(sealed.ciphertext, 'base64');
    bytes[bytes.length - 1] ^= 0xff;

    expect(() =>
      cipher.open({ ...sealed, ciphertext: bytes.toString('base64') }, 'a:b'),
    ).toThrow();
  });

  it('keeps opening old rows after the key is rotated', () => {
    const oldKey = keyOf();
    const before = cipherWith({ CALENDAR_CREDENTIALS_KEY: oldKey });
    const sealed = before.seal('refresh-token', 'a:b');

    const after = cipherWith({
      CALENDAR_CREDENTIALS_KEY: oldKey,
      CALENDAR_CREDENTIALS_KEY_2: keyOf(),
      CALENDAR_CREDENTIALS_KEY_VERSION: '2',
    });

    expect(after.open(sealed, 'a:b')).toBe('refresh-token');
    expect(after.seal('refresh-token', 'a:b').keyVersion).toBe(2);
  });

  it('fails clearly when the key is missing or the wrong size', () => {
    expect(() => cipherWith({}).seal('token', 'a:b')).toThrow(
      CalendarNotConfiguredError,
    );
    expect(() =>
      cipherWith({
        CALENDAR_CREDENTIALS_KEY: randomBytes(8).toString('base64'),
      }).seal('token', 'a:b'),
    ).toThrow(CalendarNotConfiguredError);
  });
});
