import {
  Appointment,
  AppointmentStatus,
  ACTIVE_APPOINTMENT_STATUSES,
} from '@domain/appointments/entities/appointment.entity';
import {
  AppointmentView,
  AppointmentViewRepository,
} from '@domain/appointments/repositories/appointment-view.repository';
import { ClockPort } from '@domain/common/ports/clock.port';
import { Currency } from '@domain/common/value-objects/currency.vo';
import { Money } from '@domain/common/value-objects/money.vo';

import { CalendarSyncPublisher } from '../services/calendar-sync.publisher';
import { BackfillProfessionalCalendarUseCase } from './backfill-professional-calendar.use-case';

const NOW = new Date('2026-12-05T12:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

const viewStartingIn = (id: string, days: number): AppointmentView =>
  ({
    appointment: new Appointment({
      id,
      tenantId: 'tenant-1',
      branchId: 'branch-1',
      clientId: 'client-1',
      professionalId: 'pro-1',
      serviceId: 'service-1',
      startsAt: new Date(NOW.getTime() + days * DAY_MS),
      endsAt: new Date(NOW.getTime() + days * DAY_MS + 30 * 60 * 1000),
      status: AppointmentStatus.CONFIRMED,
      price: Money.of('150.00', Currency.BOB),
    }),
  }) as AppointmentView;

describe('BackfillProfessionalCalendarUseCase', () => {
  let views: jest.Mocked<Pick<AppointmentViewRepository, 'findByProfessional'>>;
  let publisher: jest.Mocked<Pick<CalendarSyncPublisher, 'requestSync'>>;
  let useCase: BackfillProfessionalCalendarUseCase;

  beforeEach(() => {
    views = {
      findByProfessional: jest
        .fn()
        .mockResolvedValue([
          viewStartingIn('soon', 2),
          viewStartingIn('edge', 89),
          viewStartingIn('far', 120),
        ]),
    };
    publisher = { requestSync: jest.fn().mockResolvedValue(undefined) };
    useCase = new BackfillProfessionalCalendarUseCase(
      views as unknown as AppointmentViewRepository,
      { now: () => NOW } as ClockPort,
      publisher as unknown as CalendarSyncPublisher,
    );
  });

  it('asks only for the active appointments from now on', async () => {
    await useCase.execute('pro-1');

    expect(views.findByProfessional).toHaveBeenCalledWith({
      professionalId: 'pro-1',
      statuses: ACTIVE_APPOINTMENT_STATUSES,
      from: NOW,
    });
  });

  it('requests a sync for the appointments of the next 90 days only', async () => {
    const requested = await useCase.execute('pro-1');

    expect(requested).toBe(2);
    expect(publisher.requestSync.mock.calls.map(([a]) => a.id)).toEqual([
      'soon',
      'edge',
    ]);
  });
});
