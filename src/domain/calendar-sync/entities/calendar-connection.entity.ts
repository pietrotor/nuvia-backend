import { CalendarConnectionStatus } from '../value-objects/calendar-connection-status.vo';
import { CalendarProvider } from '../value-objects/calendar-provider.vo';
import { SealedCredential } from '../value-objects/sealed-credential.vo';

export interface CalendarConnectionProps {
  id: string;
  tenantId: string;
  professionalId: string;
  provider: CalendarProvider;
  accountEmail: string;
  calendarId: string;
  credential: SealedCredential;
  status: CalendarConnectionStatus;
  connectedByUserId: string | null;
  connectedAt: Date;
  revokedAt?: Date | null;
  lastErrorCode?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export class CalendarConnection {
  public readonly id: string;
  public readonly tenantId: string;
  public readonly professionalId: string;
  public readonly provider: CalendarProvider;
  public readonly accountEmail: string;
  public readonly calendarId: string;
  public readonly credential: SealedCredential;
  public readonly status: CalendarConnectionStatus;
  public readonly connectedByUserId: string | null;
  public readonly connectedAt: Date;
  public readonly revokedAt: Date | null;
  public readonly lastErrorCode: string | null;
  public readonly createdAt?: Date;
  public readonly updatedAt?: Date;

  constructor(props: CalendarConnectionProps) {
    this.id = props.id;
    this.tenantId = props.tenantId;
    this.professionalId = props.professionalId;
    this.provider = props.provider;
    this.accountEmail = props.accountEmail;
    this.calendarId = props.calendarId;
    this.credential = props.credential;
    this.status = props.status;
    this.connectedByUserId = props.connectedByUserId;
    this.connectedAt = props.connectedAt;
    this.revokedAt = props.revokedAt ?? null;
    this.lastErrorCode = props.lastErrorCode ?? null;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  get isActive(): boolean {
    return this.status === CalendarConnectionStatus.ACTIVE;
  }

  requireReauthentication(errorCode: string): CalendarConnection {
    if (this.status === CalendarConnectionStatus.REVOKED) return this;
    return new CalendarConnection({
      ...this,
      status: CalendarConnectionStatus.REAUTH_REQUIRED,
      lastErrorCode: errorCode,
    });
  }

  revoke(now: Date): CalendarConnection {
    return new CalendarConnection({
      ...this,
      status: CalendarConnectionStatus.REVOKED,
      revokedAt: now,
    });
  }

  // The same professional connects again (new consent, maybe another account):
  // the row is reused so the one-live-connection rule never has to be bent.
  reconnect(input: {
    accountEmail: string;
    credential: SealedCredential;
    connectedByUserId: string | null;
    now: Date;
  }): CalendarConnection {
    return new CalendarConnection({
      ...this,
      accountEmail: input.accountEmail,
      credential: input.credential,
      connectedByUserId: input.connectedByUserId,
      connectedAt: input.now,
      status: CalendarConnectionStatus.ACTIVE,
      revokedAt: null,
      lastErrorCode: null,
    });
  }
}
