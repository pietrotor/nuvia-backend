import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { CalendarNotConfiguredError } from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';
import { SealedCredential } from '@domain/calendar-sync/value-objects/sealed-credential.vo';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;

// Encrypts provider credentials at rest. The associated data binds each
// ciphertext to its owner, so a value copied onto another tenant's row fails to
// open instead of leaking access.
@Injectable()
export class AesGcmCredentialCipher {
  constructor(private readonly config: ConfigService) {}

  seal(plaintext: string, associatedData: string): SealedCredential {
    const keyVersion = this.currentKeyVersion();
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.keyFor(keyVersion), iv);
    cipher.setAAD(Buffer.from(associatedData, 'utf8'));
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const payload = Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
    return { ciphertext: payload.toString('base64'), keyVersion };
  }

  open(sealed: SealedCredential, associatedData: string): string {
    const payload = Buffer.from(sealed.ciphertext, 'base64');
    const iv = payload.subarray(0, IV_BYTES);
    const tag = payload.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
    const encrypted = payload.subarray(IV_BYTES + TAG_BYTES);
    const decipher = createDecipheriv(
      ALGORITHM,
      this.keyFor(sealed.keyVersion),
      iv,
    );
    decipher.setAAD(Buffer.from(associatedData, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString('utf8');
  }

  private currentKeyVersion(): number {
    const raw = this.config.get<string>('CALENDAR_CREDENTIALS_KEY_VERSION');
    const version = raw ? Number(raw) : 1;
    if (!Number.isInteger(version) || version < 1) {
      throw new CalendarNotConfiguredError('CALENDAR_CREDENTIALS_KEY_VERSION');
    }
    return version;
  }

  // Version 1 reads CALENDAR_CREDENTIALS_KEY; a rotated key N lives in
  // CALENDAR_CREDENTIALS_KEY_N so older rows keep opening during the switch.
  private keyFor(version: number): Buffer {
    const name =
      version === 1
        ? 'CALENDAR_CREDENTIALS_KEY'
        : `CALENDAR_CREDENTIALS_KEY_${version}`;
    const encoded = this.config.get<string>(name);
    const key = encoded ? Buffer.from(encoded, 'base64') : null;
    if (!key || key.length !== KEY_BYTES) {
      throw new CalendarNotConfiguredError(name);
    }
    return key;
  }
}
