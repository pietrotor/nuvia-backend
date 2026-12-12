import {
  Appointment,
  AppointmentStatus,
} from '@domain/appointments/entities/appointment.entity';
import { Currency } from '@domain/common/value-objects/currency.vo';
import { Money } from '@domain/common/value-objects/money.vo';

import {
  CalendarEventCopyPort,
  CalendarEventDescriptionCopyInput,
} from '../ports/calendar-event-copy.port';
import {
  buildCalendarEventDraft,
  shouldHaveCalendarEvent,
  toExternalEventId,
} from './build-calendar-event-draft';

const APPOINTMENT_ID = '3cb5f2ba-f01f-4a56-920b-0bc8ceae53dc';

const build = (
  status: AppointmentStatus,
  depositVerifiedAt: Date | null = null,
): Appointment =>
  new Appointment({
    id: APPOINTMENT_ID,
    tenantId: 'tenant-1',
    branchId: 'branch-1',
    clientId: 'client-1',
    professionalId: 'professional-1',
    serviceId: 'service-1',
    startsAt: new Date('2026-12-10T14:00:00.000Z'),
    endsAt: new Date('2026-12-10T14:30:00.000Z'),
    status,
    price: Money.of('150.00', Currency.BOB),
    depositVerifiedAt,
  });

const copy: jest.Mocked<CalendarEventCopyPort> = {
  title: jest.fn(
    ({ serviceName, clientName }) => `${serviceName} - ${clientName ?? '?'}`,
  ),
  description: jest.fn(
    (_input: CalendarEventDescriptionCopyInput) => 'description',
  ),
};

const draftFor = (appointment: Appointment) =>
  buildCalendarEventDraft({
    appointment,
    clientName: 'Ana Rojas',
    serviceName: 'Consulta general',
    professionalName: 'Dra. Pérez',
    branchName: 'Centro',
    timezone: 'America/La_Paz',
    clientTerm: 'paciente',
    copy,
  });

describe('buildCalendarEventDraft', () => {
  beforeEach(() => jest.clearAllMocks());

  it('marks an appointment waiting for its deposit as tentative', () => {
    expect(draftFor(build(AppointmentStatus.PENDING_DEPOSIT)).status).toBe(
      'tentative',
    );
  });

  it('marks confirmed and attended appointments as confirmed', () => {
    expect(draftFor(build(AppointmentStatus.CONFIRMED)).status).toBe(
      'confirmed',
    );
    expect(draftFor(build(AppointmentStatus.ATTENDED)).status).toBe(
      'confirmed',
    );
  });

  it('keeps the appointment times and the tenant time zone', () => {
    const draft = draftFor(build(AppointmentStatus.CONFIRMED));

    expect(draft.startsAt).toEqual(new Date('2026-12-10T14:00:00.000Z'));
    expect(draft.endsAt).toEqual(new Date('2026-12-10T14:30:00.000Z'));
    expect(draft.timeZone).toBe('America/La_Paz');
  });

  it('takes the title from the copy and never invites guests', () => {
    const draft = draftFor(build(AppointmentStatus.CONFIRMED));

    expect(draft.summary).toBe('Consulta general - Ana Rojas');
    expect(draft).not.toHaveProperty('attendees');
  });

  it('passes the business term for the person served to the description', () => {
    draftFor(build(AppointmentStatus.CONFIRMED));

    expect(copy.description).toHaveBeenCalledWith(
      expect.objectContaining({ clientTerm: 'paciente' }),
    );
  });

  it('reports the deposit as pending, verified or not required', () => {
    draftFor(build(AppointmentStatus.PENDING_DEPOSIT));
    draftFor(build(AppointmentStatus.CONFIRMED, new Date()));
    draftFor(build(AppointmentStatus.CONFIRMED));

    const states = copy.description.mock.calls.map(
      ([input]) => input.depositState,
    );
    expect(states).toEqual(['pending', 'verified', 'none']);
  });

  it('flags an attended appointment in the description input', () => {
    draftFor(build(AppointmentStatus.ATTENDED));

    expect(copy.description).toHaveBeenCalledWith(
      expect.objectContaining({ attended: true }),
    );
  });

  it('derives a stable provider event id from the appointment id', () => {
    const draft = draftFor(build(AppointmentStatus.CONFIRMED));

    expect(draft.eventId).toBe('3cb5f2baf01f4a56920b0bc8ceae53dc');
    expect(toExternalEventId(APPOINTMENT_ID)).toBe(draft.eventId);
    expect(draft.eventId).toMatch(/^[a-v0-9]{5,1024}$/);
  });

  it('tags the event with the appointment and tenant for traceability', () => {
    expect(
      draftFor(build(AppointmentStatus.CONFIRMED)).privateProperties,
    ).toEqual({ nuviAppointmentId: APPOINTMENT_ID, nuviTenantId: 'tenant-1' });
  });
});

describe('shouldHaveCalendarEvent', () => {
  it('keeps events for open and attended appointments', () => {
    expect(shouldHaveCalendarEvent(AppointmentStatus.PENDING_DEPOSIT)).toBe(
      true,
    );
    expect(shouldHaveCalendarEvent(AppointmentStatus.CONFIRMED)).toBe(true);
    expect(shouldHaveCalendarEvent(AppointmentStatus.ATTENDED)).toBe(true);
  });

  it('removes events for cancelled, released and no-show appointments', () => {
    expect(shouldHaveCalendarEvent(AppointmentStatus.CANCELLED)).toBe(false);
    expect(shouldHaveCalendarEvent(AppointmentStatus.RELEASED)).toBe(false);
    expect(shouldHaveCalendarEvent(AppointmentStatus.NO_SHOW)).toBe(false);
  });
});
