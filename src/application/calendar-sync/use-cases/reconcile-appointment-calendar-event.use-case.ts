import { Inject, Injectable } from '@nestjs/common';

import {
  AppointmentView,
  APPOINTMENT_VIEW_REPOSITORY,
  AppointmentViewRepository,
} from '@domain/appointments/repositories/appointment-view.repository';
import {
  BRANCH_REPOSITORY,
  BranchRepository,
} from '@domain/branches/repositories/branch.repository';
import {
  BUSINESS_CONFIG_REPOSITORY,
  BusinessConfigRepository,
} from '@domain/business-config/repositories/business-config.repository';
import {
  categoryLexicon,
  DEFAULT_BUSINESS_CATEGORY,
} from '@domain/business-config/value-objects/business-category.vo';
import { AppointmentCalendarEvent } from '@domain/calendar-sync/entities/appointment-calendar-event.entity';
import { CalendarConnection } from '@domain/calendar-sync/entities/calendar-connection.entity';
import { CalendarAuthorizationRevokedError } from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';
import {
  CALENDAR_EVENT_COPY_PORT,
  CalendarEventCopyPort,
} from '@domain/calendar-sync/ports/calendar-event-copy.port';
import {
  EXTERNAL_CALENDAR_PORT,
  ExternalCalendarPort,
} from '@domain/calendar-sync/ports/external-calendar.port';
import {
  APPOINTMENT_CALENDAR_EVENT_REPOSITORY,
  AppointmentCalendarEventRepository,
  CalendarEventLocation,
} from '@domain/calendar-sync/repositories/appointment-calendar-event.repository';
import {
  CALENDAR_CONNECTION_REPOSITORY,
  CalendarConnectionRepository,
} from '@domain/calendar-sync/repositories/calendar-connection.repository';
import {
  buildCalendarEventDraft,
  shouldHaveCalendarEvent,
} from '@domain/calendar-sync/services/build-calendar-event-draft';
import {
  CALENDAR_FALLBACK_TIMEZONE,
  calendarSyncBackoffMs,
} from '@domain/calendar-sync/services/calendar-sync-limits';
import { CalendarConnectionStatus } from '@domain/calendar-sync/value-objects/calendar-connection-status.vo';
import { DomainException } from '@domain/common/exceptions';
import { CLOCK_PORT, ClockPort } from '@domain/common/ports/clock.port';
import { LOGGER_PORT, LoggerPort } from '@domain/common/ports/logger.port';
import {
  TENANT_REPOSITORY,
  TenantRepository,
} from '@domain/tenants/repositories/tenant.repository';

export type ReconcileCalendarEventOutcome =
  | 'synced'
  | 'parked'
  | 'retry'
  | 'skipped';

const NO_LOCATION: CalendarEventLocation = {
  connectionId: null,
  professionalId: null,
  externalCalendarId: null,
  externalEventId: null,
};

// Brings one appointment's calendar event in line with the appointment as it is
// right now. It reads the current state instead of replaying changes, so any
// number of edits in a row ends in one correct event and order never matters.
// Runs in a worker, never inside an appointment use case.
@Injectable()
export class ReconcileAppointmentCalendarEventUseCase {
  constructor(
    @Inject(APPOINTMENT_CALENDAR_EVENT_REPOSITORY)
    private readonly events: AppointmentCalendarEventRepository,
    @Inject(CALENDAR_CONNECTION_REPOSITORY)
    private readonly connections: CalendarConnectionRepository,
    @Inject(APPOINTMENT_VIEW_REPOSITORY)
    private readonly views: AppointmentViewRepository,
    @Inject(BRANCH_REPOSITORY) private readonly branches: BranchRepository,
    @Inject(TENANT_REPOSITORY) private readonly tenants: TenantRepository,
    @Inject(BUSINESS_CONFIG_REPOSITORY)
    private readonly businessConfigs: BusinessConfigRepository,
    @Inject(CALENDAR_EVENT_COPY_PORT)
    private readonly copy: CalendarEventCopyPort,
    @Inject(EXTERNAL_CALENDAR_PORT)
    private readonly calendar: ExternalCalendarPort,
    @Inject(CLOCK_PORT) private readonly clock: ClockPort,
    @Inject(LOGGER_PORT) private readonly logger: LoggerPort,
  ) {}

  async execute(eventId: string): Promise<ReconcileCalendarEventOutcome> {
    const row = await this.events.findById(eventId);
    if (!row || !row.isPending || row.parkedAt) return 'skipped';

    // The connection a provider call is made with, kept to know whose access
    // failed when the provider answers "revoked".
    const used: { connection: CalendarConnection | null } = {
      connection: null,
    };
    try {
      return await this.reconcile(row, used);
    } catch (error) {
      return this.handleFailure(row, error, used.connection);
    }
  }

  private async reconcile(
    row: AppointmentCalendarEvent,
    used: { connection: CalendarConnection | null },
  ): Promise<ReconcileCalendarEventOutcome> {
    const now = this.clock.now();
    const version = row.requestedVersion;

    const view = await this.views.findById(row.appointmentId);
    if (!view) {
      await this.finish(row, version, NO_LOCATION, now);
      return 'synced';
    }

    const { appointment } = view;
    const wanted = shouldHaveCalendarEvent(appointment.status);
    const target = wanted
      ? await this.connections.findCurrentByProfessional(
          appointment.professionalId,
        )
      : null;
    const previous =
      row.hasExternalEvent && row.connectionId
        ? await this.connections.findById(row.connectionId)
        : null;

    // 1. Take the event out of the calendar it no longer belongs to.
    if (previous && row.externalCalendarId && row.externalEventId) {
      const stays = wanted && target?.id === previous.id;
      if (!stays) {
        if (previous.isActive) {
          used.connection = previous;
          await this.calendar.cancelEvent(previous, {
            calendarId: row.externalCalendarId,
            eventId: row.externalEventId,
          });
        } else if (
          !wanted &&
          previous.status === CalendarConnectionStatus.REAUTH_REQUIRED
        ) {
          // It has to disappear but the access is expired: wait for the reconnect.
          await this.events.park({
            id: row.id,
            connectionId: previous.id,
            errorCode: previous.lastErrorCode ?? 'CALENDAR_REAUTH_REQUIRED',
            now,
          });
          return 'parked';
        }
        // Otherwise the old calendar can no longer be reached (revoked, or
        // expired while the appointment moved on): the new one must not wait.
      }
    }

    // 2. Write it into the calendar it belongs to now.
    if (!wanted) {
      await this.finish(
        row,
        version,
        previous
          ? {
              connectionId: previous.id,
              professionalId: row.professionalId,
              externalCalendarId: null,
              externalEventId: null,
            }
          : NO_LOCATION,
        now,
      );
      return 'synced';
    }
    if (!target) {
      // The professional has no calendar. A later connection backfills.
      await this.finish(row, version, NO_LOCATION, now);
      return 'synced';
    }
    if (!target.isActive) {
      await this.events.park({
        id: row.id,
        connectionId: target.id,
        errorCode: target.lastErrorCode ?? 'CALENDAR_REAUTH_REQUIRED',
        now,
      });
      return 'parked';
    }

    used.connection = target;
    const ref = await this.calendar.upsertEvent(
      target,
      await this.draftFor(view),
    );
    await this.finish(
      row,
      version,
      {
        connectionId: target.id,
        professionalId: appointment.professionalId,
        externalCalendarId: ref.calendarId,
        externalEventId: ref.eventId,
      },
      now,
    );
    return 'synced';
  }

  private finish(
    row: AppointmentCalendarEvent,
    version: number,
    location: CalendarEventLocation,
    now: Date,
  ): Promise<void> {
    return this.events.markSynced({ id: row.id, version, location, now });
  }

  private async draftFor(view: AppointmentView) {
    const { appointment } = view;
    const [branch, tenant, config] = await Promise.all([
      this.branches.findById(appointment.branchId),
      this.tenants.findById(appointment.tenantId),
      this.businessConfigs.findByTenant(),
    ]);

    return buildCalendarEventDraft({
      appointment,
      clientName: view.client.name,
      serviceName: view.service.name,
      professionalName: view.professional.name,
      branchName: branch?.name ?? 'Sucursal',
      timezone:
        branch?.timezone ?? tenant?.timezone ?? CALENDAR_FALLBACK_TIMEZONE,
      clientTerm: categoryLexicon(
        config?.businessCategory ?? DEFAULT_BUSINESS_CATEGORY,
      ).client,
      copy: this.copy,
    });
  }

  private async handleFailure(
    row: AppointmentCalendarEvent,
    error: unknown,
    connection: CalendarConnection | null,
  ): Promise<ReconcileCalendarEventOutcome> {
    const now = this.clock.now();

    if (error instanceof CalendarAuthorizationRevokedError && connection) {
      // Retrying cannot help: only a new consent can. The owner sees
      // "Reconectar" in the panel and every parked appointment resumes then.
      await this.connections.save(
        connection.requireReauthentication(error.code),
      );
      await this.events.park({
        id: row.id,
        connectionId: connection.id,
        errorCode: error.code,
        now,
      });
      this.logger.warn(
        `Calendar connection ${connection.id} needs a new consent (appointment ${row.appointmentId})`,
        ReconcileAppointmentCalendarEventUseCase.name,
      );
      return 'parked';
    }

    const errorCode =
      error instanceof DomainException ? error.code : 'UNEXPECTED_ERROR';
    await this.events.recordFailure({
      id: row.id,
      errorCode,
      nextAttemptAt: new Date(
        now.getTime() + calendarSyncBackoffMs(row.attemptCount + 1),
      ),
    });
    this.logger.warn(
      `Calendar sync of appointment ${row.appointmentId} failed (${errorCode}), attempt ${row.attemptCount + 1}: ${error instanceof Error ? error.message : String(error)}`,
      ReconcileAppointmentCalendarEventUseCase.name,
    );
    return 'retry';
  }
}
