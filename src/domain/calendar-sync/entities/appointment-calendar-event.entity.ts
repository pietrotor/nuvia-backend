export interface AppointmentCalendarEventProps {
  id: string;
  tenantId: string;
  appointmentId: string;
  // Where the event lives right now. Null until the first successful sync, and
  // again when the professional has no connected calendar.
  connectionId: string | null;
  professionalId: string | null;
  externalCalendarId: string | null;
  externalEventId: string | null;
  requestedVersion: number;
  syncedVersion: number;
  attemptCount: number;
  nextAttemptAt: Date;
  leaseUntil: Date | null;
  // Waiting for the owner to reconnect: the dispatcher skips it until then.
  parkedAt: Date | null;
  lastErrorCode: string | null;
  syncedAt: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export class AppointmentCalendarEvent {
  public readonly id: string;
  public readonly tenantId: string;
  public readonly appointmentId: string;
  public readonly connectionId: string | null;
  public readonly professionalId: string | null;
  public readonly externalCalendarId: string | null;
  public readonly externalEventId: string | null;
  public readonly requestedVersion: number;
  public readonly syncedVersion: number;
  public readonly attemptCount: number;
  public readonly nextAttemptAt: Date;
  public readonly leaseUntil: Date | null;
  public readonly parkedAt: Date | null;
  public readonly lastErrorCode: string | null;
  public readonly syncedAt: Date | null;
  public readonly createdAt?: Date;
  public readonly updatedAt?: Date;

  constructor(props: AppointmentCalendarEventProps) {
    this.id = props.id;
    this.tenantId = props.tenantId;
    this.appointmentId = props.appointmentId;
    this.connectionId = props.connectionId;
    this.professionalId = props.professionalId;
    this.externalCalendarId = props.externalCalendarId;
    this.externalEventId = props.externalEventId;
    this.requestedVersion = props.requestedVersion;
    this.syncedVersion = props.syncedVersion;
    this.attemptCount = props.attemptCount;
    this.nextAttemptAt = props.nextAttemptAt;
    this.leaseUntil = props.leaseUntil;
    this.parkedAt = props.parkedAt;
    this.lastErrorCode = props.lastErrorCode;
    this.syncedAt = props.syncedAt;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  get isPending(): boolean {
    return this.requestedVersion > this.syncedVersion;
  }

  get hasExternalEvent(): boolean {
    return this.externalEventId !== null && this.connectionId !== null;
  }
}
