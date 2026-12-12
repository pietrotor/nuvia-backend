import { Inject, Injectable } from '@nestjs/common';

import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { PlanEntitlements } from '@application/subscriptions/services/plan-entitlements.service';
import { BackfillProfessionalCalendarUseCase } from './backfill-professional-calendar.use-case';
import { AuditAction } from '@domain/audit/entities/audit-log.entity';
import { CalendarAuthorizationInvalidError } from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';
import {
  CALENDAR_AUTHORIZATION_STATE_PORT,
  CalendarAuthorizationStatePort,
  ConsumedCalendarAuthorizationState,
} from '@domain/calendar-sync/ports/calendar-authorization-state.port';
import {
  CALENDAR_AUTHORIZATION_PORT,
  CalendarAuthorizationPort,
} from '@domain/calendar-sync/ports/calendar-authorization.port';
import {
  APPOINTMENT_CALENDAR_EVENT_REPOSITORY,
  AppointmentCalendarEventRepository,
} from '@domain/calendar-sync/repositories/appointment-calendar-event.repository';
import {
  CALENDAR_CONNECTION_REPOSITORY,
  CalendarConnectionRepository,
} from '@domain/calendar-sync/repositories/calendar-connection.repository';
import { CalendarProvider } from '@domain/calendar-sync/value-objects/calendar-provider.vo';
import { CLOCK_PORT, ClockPort } from '@domain/common/ports/clock.port';
import { ProfessionalNotFoundError } from '@domain/professionals/exceptions/professional.exceptions';
import {
  PROFESSIONAL_REPOSITORY,
  ProfessionalRepository,
} from '@domain/professionals/repositories/professional.repository';
import { DomainException } from '@domain/common/exceptions';
import { PlanFeature } from '@domain/subscriptions/value-objects/plan-config.vo';
import {
  TENANT_CONTEXT_PORT,
  TenantContextPort,
} from '@domain/tenants/ports/tenant-context.port';

const DEFAULT_CALENDAR_ID = 'primary';

// The callback always ends in a redirect, so a business failure is an outcome
// the controller can show, not an exception that would leave a blank page.
export interface CompleteCalendarConnectionOutcome {
  professionalId: string | null;
  failureCode: string | null;
}

// Runs from the public OAuth callback: there is no session, so the tenant comes
// from the one-time state stored when the owner started the connection.
@Injectable()
export class CompleteProfessionalCalendarConnectionUseCase {
  constructor(
    @Inject(CALENDAR_AUTHORIZATION_STATE_PORT)
    private readonly states: CalendarAuthorizationStatePort,
    @Inject(CALENDAR_AUTHORIZATION_PORT)
    private readonly authorization: CalendarAuthorizationPort,
    @Inject(PROFESSIONAL_REPOSITORY)
    private readonly professionals: ProfessionalRepository,
    @Inject(CALENDAR_CONNECTION_REPOSITORY)
    private readonly connections: CalendarConnectionRepository,
    @Inject(APPOINTMENT_CALENDAR_EVENT_REPOSITORY)
    private readonly events: AppointmentCalendarEventRepository,
    @Inject(TENANT_CONTEXT_PORT)
    private readonly tenantContext: TenantContextPort,
    @Inject(CLOCK_PORT) private readonly clock: ClockPort,
    private readonly entitlements: PlanEntitlements,
    private readonly audit: AuditRecorder,
    private readonly backfill: BackfillProfessionalCalendarUseCase,
  ) {}

  async execute(input: {
    code: string;
    state: string;
  }): Promise<CompleteCalendarConnectionOutcome> {
    const consumed = await this.states.consume(input.state);
    if (!consumed) {
      return {
        professionalId: null,
        failureCode: new CalendarAuthorizationInvalidError().code,
      };
    }

    return this.tenantContext.runWithTenant(consumed.tenantId, async () => {
      try {
        await this.connect(input.code, consumed);
        return { professionalId: consumed.professionalId, failureCode: null };
      } catch (error) {
        if (!(error instanceof DomainException)) throw error;
        return {
          professionalId: consumed.professionalId,
          failureCode: error.code,
        };
      }
    });
  }

  private async connect(
    code: string,
    consumed: ConsumedCalendarAuthorizationState,
  ): Promise<void> {
    await this.entitlements.assertFeatureEnabled(PlanFeature.CALENDAR_SYNC);

    const professional = await this.professionals.findById(
      consumed.professionalId,
    );
    if (!professional) {
      throw new ProfessionalNotFoundError(consumed.professionalId);
    }

    const completed = await this.authorization.completeAuthorization({
      code,
      codeVerifier: consumed.codeVerifier,
      tenantId: consumed.tenantId,
      professionalId: professional.id,
    });
    const now = this.clock.now();
    const current = await this.connections.findCurrentByProfessional(
      professional.id,
    );

    const connection = current
      ? await this.connections.save(
          current.reconnect({
            accountEmail: completed.accountEmail,
            credential: completed.credential,
            connectedByUserId: consumed.userId,
            now,
          }),
        )
      : await this.connections.create({
          professionalId: professional.id,
          provider: CalendarProvider.GOOGLE,
          accountEmail: completed.accountEmail,
          calendarId: DEFAULT_CALENDAR_ID,
          credential: completed.credential,
          connectedByUserId: consumed.userId,
          connectedAt: now,
        });

    // The previous Google account no longer needs access.
    if (current && current.accountEmail !== connection.accountEmail) {
      await this.authorization.revoke(current);
    }

    // Changes made while the calendar was disconnected or expired are waiting.
    await this.events.unparkByConnection(connection.id, now);
    // Appointments already booked for the next weeks have to reach the calendar too.
    await this.backfill.execute(professional.id);

    await this.audit.record({
      action: AuditAction.PROFESSIONAL_CALENDAR_CONNECTED,
      entity: 'professional',
      entityId: professional.id,
      before: current ? { accountEmail: current.accountEmail } : null,
      after: { accountEmail: connection.accountEmail },
      userId: consumed.userId,
    });
  }
}
