import {
  Appointment,
  AppointmentStatus,
} from '@domain/appointments/entities/appointment.entity';

import {
  CalendarDepositState,
  CalendarEventCopyPort,
} from '../ports/calendar-event-copy.port';
import {
  CalendarEventDraft,
  CalendarEventStatus,
} from '../ports/external-calendar.port';

// Cancelled, released and no-show appointments free the slot, so their event
// leaves the doctor's calendar. Attended ones stay as a record of the visit.
const ABSENT_STATUSES: ReadonlySet<AppointmentStatus> = new Set([
  AppointmentStatus.CANCELLED,
  AppointmentStatus.RELEASED,
  AppointmentStatus.NO_SHOW,
]);

export function shouldHaveCalendarEvent(status: AppointmentStatus): boolean {
  return !ABSENT_STATUSES.has(status);
}

// Provider event ids are lowercase letters and digits only, so the appointment
// uuid without its dashes is valid as is and stays the same on every retry.
export function toExternalEventId(appointmentId: string): string {
  return appointmentId.replace(/-/g, '').toLowerCase();
}

function eventStatus(status: AppointmentStatus): CalendarEventStatus {
  return status === AppointmentStatus.PENDING_DEPOSIT
    ? 'tentative'
    : 'confirmed';
}

function depositState(appointment: Appointment): CalendarDepositState {
  if (appointment.status === AppointmentStatus.PENDING_DEPOSIT)
    return 'pending';
  return appointment.depositVerifiedAt ? 'verified' : 'none';
}

export interface BuildCalendarEventDraftInput {
  appointment: Appointment;
  clientName: string | null;
  serviceName: string;
  professionalName: string;
  branchName: string;
  timezone: string;
  clientTerm: string;
  copy: CalendarEventCopyPort;
}

// No guests on purpose: clients reach us through WhatsApp and rarely have an
// email, and a guest would make the provider send them one.
export function buildCalendarEventDraft(
  input: BuildCalendarEventDraftInput,
): CalendarEventDraft {
  const { appointment } = input;

  return {
    eventId: toExternalEventId(appointment.id),
    summary: input.copy.title({
      serviceName: input.serviceName,
      clientName: input.clientName,
    }),
    description: input.copy.description({
      clientTerm: input.clientTerm,
      clientName: input.clientName,
      professionalName: input.professionalName,
      branchName: input.branchName,
      depositState: depositState(appointment),
      attended: appointment.status === AppointmentStatus.ATTENDED,
    }),
    startsAt: appointment.startsAt,
    endsAt: appointment.endsAt,
    timeZone: input.timezone,
    status: eventStatus(appointment.status),
    privateProperties: {
      nuviAppointmentId: appointment.id,
      nuviTenantId: appointment.tenantId,
    },
  };
}
