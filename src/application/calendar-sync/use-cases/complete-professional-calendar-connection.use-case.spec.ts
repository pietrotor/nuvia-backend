import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { PlanEntitlements } from '@application/subscriptions/services/plan-entitlements.service';
import { AuditAction } from '@domain/audit/entities/audit-log.entity';
import { CalendarConnection } from '@domain/calendar-sync/entities/calendar-connection.entity';
import {
  CalendarRefreshTokenMissingError,
  CalendarScopeNotGrantedError,
} from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';
import { CalendarAuthorizationPort } from '@domain/calendar-sync/ports/calendar-authorization.port';
import { CalendarAuthorizationStatePort } from '@domain/calendar-sync/ports/calendar-authorization-state.port';
import { AppointmentCalendarEventRepository } from '@domain/calendar-sync/repositories/appointment-calendar-event.repository';
import { CalendarConnectionRepository } from '@domain/calendar-sync/repositories/calendar-connection.repository';
import { CalendarConnectionStatus } from '@domain/calendar-sync/value-objects/calendar-connection-status.vo';
import { CalendarProvider } from '@domain/calendar-sync/value-objects/calendar-provider.vo';
import { ClockPort } from '@domain/common/ports/clock.port';
import { Professional } from '@domain/professionals/entities/professional.entity';
import { ProfessionalRepository } from '@domain/professionals/repositories/professional.repository';
import { PlanFeatureNotAvailableError } from '@domain/subscriptions/exceptions/subscription.exceptions';
import { TenantContextPort } from '@domain/tenants/ports/tenant-context.port';

import { BackfillProfessionalCalendarUseCase } from './backfill-professional-calendar.use-case';
import { CompleteProfessionalCalendarConnectionUseCase } from './complete-professional-calendar-connection.use-case';

const NOW = new Date('2026-12-05T12:00:00.000Z');
const CREDENTIAL = { ciphertext: 'sealed', keyVersion: 1 };

const professional = new Professional({
  id: 'pro-1',
  tenantId: 'tenant-1',
  name: 'Dra. Pérez',
  isActive: true,
});

const connection = (overrides: Partial<CalendarConnection> = {}) =>
  new CalendarConnection({
    id: 'conn-1',
    tenantId: 'tenant-1',
    professionalId: 'pro-1',
    provider: CalendarProvider.GOOGLE,
    accountEmail: 'old@gmail.com',
    calendarId: 'primary',
    credential: { ciphertext: 'old', keyVersion: 1 },
    status: CalendarConnectionStatus.REAUTH_REQUIRED,
    connectedByUserId: null,
    connectedAt: new Date('2026-11-01T00:00:00.000Z'),
    lastErrorCode: 'CALENDAR_AUTHORIZATION_REVOKED',
    ...overrides,
  });

describe('CompleteProfessionalCalendarConnectionUseCase', () => {
  let states: jest.Mocked<Pick<CalendarAuthorizationStatePort, 'consume'>>;
  let authorization: jest.Mocked<
    Pick<CalendarAuthorizationPort, 'completeAuthorization' | 'revoke'>
  >;
  let professionals: jest.Mocked<Pick<ProfessionalRepository, 'findById'>>;
  let connections: jest.Mocked<
    Pick<
      CalendarConnectionRepository,
      'findCurrentByProfessional' | 'create' | 'save'
    >
  >;
  let events: jest.Mocked<
    Pick<AppointmentCalendarEventRepository, 'unparkByConnection'>
  >;
  let tenantContext: Pick<TenantContextPort, 'runWithTenant'>;
  let entitlements: jest.Mocked<Pick<PlanEntitlements, 'assertFeatureEnabled'>>;
  let audit: jest.Mocked<Pick<AuditRecorder, 'record'>>;
  let backfill: jest.Mocked<
    Pick<BackfillProfessionalCalendarUseCase, 'execute'>
  >;
  let useCase: CompleteProfessionalCalendarConnectionUseCase;

  beforeEach(() => {
    states = {
      consume: jest.fn().mockResolvedValue({
        tenantId: 'tenant-1',
        professionalId: 'pro-1',
        userId: 'user-1',
        codeVerifier: 'verifier',
      }),
    };
    authorization = {
      completeAuthorization: jest.fn().mockResolvedValue({
        accountEmail: 'doctor@gmail.com',
        credential: CREDENTIAL,
      }),
      revoke: jest.fn().mockResolvedValue(undefined),
    };
    professionals = { findById: jest.fn().mockResolvedValue(professional) };
    connections = {
      findCurrentByProfessional: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation((data) =>
        Promise.resolve(
          connection({
            ...data,
            status: CalendarConnectionStatus.ACTIVE,
            lastErrorCode: null,
          }),
        ),
      ),
      save: jest.fn().mockImplementation((value) => Promise.resolve(value)),
    };
    events = { unparkByConnection: jest.fn().mockResolvedValue(0) };
    tenantContext = {
      runWithTenant: jest.fn(<T>(_tenantId: string, fn: () => T): T => fn()),
    };
    entitlements = {
      assertFeatureEnabled: jest.fn().mockResolvedValue(undefined),
    };
    audit = { record: jest.fn().mockResolvedValue(undefined) };
    backfill = { execute: jest.fn().mockResolvedValue(0) };

    useCase = new CompleteProfessionalCalendarConnectionUseCase(
      states as unknown as CalendarAuthorizationStatePort,
      authorization as unknown as CalendarAuthorizationPort,
      professionals as unknown as ProfessionalRepository,
      connections as unknown as CalendarConnectionRepository,
      events as unknown as AppointmentCalendarEventRepository,
      tenantContext as unknown as TenantContextPort,
      { now: () => NOW } as ClockPort,
      entitlements as unknown as PlanEntitlements,
      audit as unknown as AuditRecorder,
      backfill as unknown as BackfillProfessionalCalendarUseCase,
    );
  });

  it('connects the professional using the tenant stored in the state', async () => {
    const outcome = await useCase.execute({ code: 'code', state: 'state' });

    expect(jest.mocked(tenantContext.runWithTenant)).toHaveBeenCalledWith(
      'tenant-1',
      expect.any(Function),
    );
    expect(authorization.completeAuthorization).toHaveBeenCalledWith({
      code: 'code',
      codeVerifier: 'verifier',
      tenantId: 'tenant-1',
      professionalId: 'pro-1',
    });
    expect(connections.create).toHaveBeenCalledWith(
      expect.objectContaining({
        professionalId: 'pro-1',
        accountEmail: 'doctor@gmail.com',
        credential: CREDENTIAL,
        connectedByUserId: 'user-1',
      }),
    );
    expect(outcome).toEqual({ professionalId: 'pro-1', failureCode: null });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.PROFESSIONAL_CALENDAR_CONNECTED,
      }),
    );
  });

  it('sends the already booked appointments of the professional to the new calendar', async () => {
    await useCase.execute({ code: 'code', state: 'state' });

    expect(backfill.execute).toHaveBeenCalledWith('pro-1');
  });

  it('does not backfill when the connection failed', async () => {
    authorization.completeAuthorization.mockRejectedValue(
      new CalendarScopeNotGrantedError(),
    );

    await useCase.execute({ code: 'code', state: 'state' });

    expect(backfill.execute).not.toHaveBeenCalled();
  });

  it('never writes the credential to the audit log', async () => {
    await useCase.execute({ code: 'code', state: 'state' });

    expect(JSON.stringify(audit.record.mock.calls)).not.toContain('sealed');
  });

  it('rejects a state that expired or was already used', async () => {
    states.consume.mockResolvedValue(null);

    const outcome = await useCase.execute({ code: 'code', state: 'used' });

    expect(outcome).toEqual({
      professionalId: null,
      failureCode: 'CALENDAR_AUTHORIZATION_INVALID',
    });
    expect(authorization.completeAuthorization).not.toHaveBeenCalled();
    expect(connections.create).not.toHaveBeenCalled();
  });

  it('reports a missing calendar permission without saving anything', async () => {
    authorization.completeAuthorization.mockRejectedValue(
      new CalendarScopeNotGrantedError(),
    );

    const outcome = await useCase.execute({ code: 'code', state: 'state' });

    expect(outcome).toEqual({
      professionalId: 'pro-1',
      failureCode: 'CALENDAR_SCOPE_NOT_GRANTED',
    });
    expect(connections.create).not.toHaveBeenCalled();
    expect(connections.save).not.toHaveBeenCalled();
  });

  it('reports a missing refresh token without saving anything', async () => {
    authorization.completeAuthorization.mockRejectedValue(
      new CalendarRefreshTokenMissingError(),
    );

    const outcome = await useCase.execute({ code: 'code', state: 'state' });

    expect(outcome.failureCode).toBe('CALENDAR_REFRESH_TOKEN_MISSING');
    expect(connections.create).not.toHaveBeenCalled();
  });

  it('refuses to connect when the plan does not include calendar sync', async () => {
    entitlements.assertFeatureEnabled.mockRejectedValue(
      new PlanFeatureNotAvailableError('sincronización con Google Calendar'),
    );

    const outcome = await useCase.execute({ code: 'code', state: 'state' });

    expect(outcome.failureCode).toBe('PLAN_FEATURE_NOT_AVAILABLE');
    expect(authorization.completeAuthorization).not.toHaveBeenCalled();
  });

  it('reactivates an expired connection and wakes the waiting appointments', async () => {
    connections.findCurrentByProfessional.mockResolvedValue(connection());

    await useCase.execute({ code: 'code', state: 'state' });

    expect(connections.create).not.toHaveBeenCalled();
    const saved = connections.save.mock.calls[0][0];
    expect(saved.status).toBe(CalendarConnectionStatus.ACTIVE);
    expect(saved.lastErrorCode).toBeNull();
    expect(saved.credential).toEqual(CREDENTIAL);
    expect(events.unparkByConnection).toHaveBeenCalledWith('conn-1', NOW);
  });

  it('revokes the previous Google account when another one is connected', async () => {
    const previous = connection();
    connections.findCurrentByProfessional.mockResolvedValue(previous);

    await useCase.execute({ code: 'code', state: 'state' });

    expect(authorization.revoke).toHaveBeenCalledWith(previous);
  });

  it('keeps the existing access when the same account connects again', async () => {
    connections.findCurrentByProfessional.mockResolvedValue(
      connection({ accountEmail: 'doctor@gmail.com' }),
    );

    await useCase.execute({ code: 'code', state: 'state' });

    expect(authorization.revoke).not.toHaveBeenCalled();
  });
});
