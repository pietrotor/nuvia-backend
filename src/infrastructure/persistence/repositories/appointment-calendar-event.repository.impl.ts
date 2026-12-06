import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm';

import { AppointmentCalendarEvent } from '@domain/calendar-sync/entities/appointment-calendar-event.entity';
import {
  AppointmentCalendarEventRepository,
  CalendarEventLocation,
} from '@domain/calendar-sync/repositories/appointment-calendar-event.repository';
import { CALENDAR_SYNC_PER_TENANT_CAP } from '@domain/calendar-sync/services/calendar-sync-limits';
import { DatabaseErrorTranslator } from '@infrastructure/errors/database-error.translator';
import { TenantContextService } from '@infrastructure/tenancy/tenant-context.service';

import { DrizzleService } from '../drizzle/drizzle.service';
import { AppointmentCalendarEventMapper } from '../drizzle/mappers/appointment-calendar-event.mapper';
import { appointmentCalendarEvents } from '../drizzle/schema/calendar-sync.schema';
import { tenantFairnessRankSql } from './tenant-fairness-rank.sql';
import { TenantScopedRepository } from './tenant-scoped.repository';

const table = appointmentCalendarEvents;

@Injectable()
export class DrizzleAppointmentCalendarEventRepository
  extends TenantScopedRepository
  implements AppointmentCalendarEventRepository
{
  constructor(drizzle: DrizzleService, tenantContext: TenantContextService) {
    super(drizzle, tenantContext);
  }

  async findById(id: string): Promise<AppointmentCalendarEvent | null> {
    const [row] = await this.selectFrom(table, eq(table.id, id));
    return row ? AppointmentCalendarEventMapper.toDomain(row) : null;
  }

  async findByAppointmentId(
    appointmentId: string,
  ): Promise<AppointmentCalendarEvent | null> {
    const [row] = await this.selectFrom(
      table,
      eq(table.appointmentId, appointmentId),
    );
    return row ? AppointmentCalendarEventMapper.toDomain(row) : null;
  }

  async requestSync(input: {
    appointmentId: string;
    now: Date;
  }): Promise<AppointmentCalendarEvent> {
    try {
      const [row] = await this.drizzle.db
        .insert(table)
        .values({
          tenantId: this.tenantId,
          appointmentId: input.appointmentId,
          requestedVersion: 1,
          nextAttemptAt: input.now,
        })
        .onConflictDoUpdate({
          target: [table.tenantId, table.appointmentId],
          // A parked row stays parked: only a reconnect makes it due again.
          set: {
            requestedVersion: sql`${table.requestedVersion} + 1`,
            nextAttemptAt: input.now,
            attemptCount: 0,
          },
        })
        .returning();
      return AppointmentCalendarEventMapper.toDomain(row);
    } catch (error) {
      throw DatabaseErrorTranslator.toDomain(error);
    }
  }

  async claimDueUnscoped(
    now: Date,
    limit: number,
    leaseUntil: Date,
  ): Promise<AppointmentCalendarEvent[]> {
    const due = and(
      gt(table.requestedVersion, table.syncedVersion),
      isNull(table.parkedAt),
      lte(table.nextAttemptAt, now),
      or(isNull(table.leaseUntil), lte(table.leaseUntil, now)),
    );

    const ranked = this.drizzle.db
      .select({
        id: table.id,
        nextAttemptAt: table.nextAttemptAt,
        rn: tenantFairnessRankSql(
          table.tenantId,
          table.nextAttemptAt,
          table.id,
        ).as('rn'),
      })
      .from(table)
      .where(due)
      .as('ranked');

    const idRows = await this.drizzle.db
      .select({ id: ranked.id })
      .from(ranked)
      .where(sql`${ranked.rn} <= ${CALENDAR_SYNC_PER_TENANT_CAP}`)
      .orderBy(asc(ranked.nextAttemptAt), asc(ranked.id))
      .limit(limit);
    if (idRows.length === 0) return [];

    // The due condition is checked again on the update, so two workers that
    // ranked the same rows can never both reserve one.
    const rows = await this.drizzle.db
      .update(table)
      .set({ leaseUntil })
      .where(
        and(
          inArray(
            table.id,
            idRows.map((row) => row.id),
          ),
          due,
        ),
      )
      .returning();
    return rows.map(AppointmentCalendarEventMapper.toDomain);
  }

  async markSynced(input: {
    id: string;
    version: number;
    location: CalendarEventLocation;
    now: Date;
  }): Promise<void> {
    await this.drizzle.db
      .update(table)
      .set({
        // Never moves backwards when a newer change was requested meanwhile.
        syncedVersion: sql`greatest(${table.syncedVersion}, ${input.version})`,
        connectionId: input.location.connectionId,
        professionalId: input.location.professionalId,
        externalCalendarId: input.location.externalCalendarId,
        externalEventId: input.location.externalEventId,
        attemptCount: 0,
        lastErrorCode: null,
        leaseUntil: null,
        syncedAt: input.now,
      })
      .where(this.scope(table, eq(table.id, input.id)));
  }

  async recordFailure(input: {
    id: string;
    errorCode: string;
    nextAttemptAt: Date;
  }): Promise<void> {
    await this.drizzle.db
      .update(table)
      .set({
        attemptCount: sql`${table.attemptCount} + 1`,
        lastErrorCode: input.errorCode,
        nextAttemptAt: input.nextAttemptAt,
        leaseUntil: null,
      })
      .where(this.scope(table, eq(table.id, input.id)));
  }

  async park(input: {
    id: string;
    connectionId: string;
    errorCode: string;
    now: Date;
  }): Promise<void> {
    await this.updateIn(
      table,
      {
        connectionId: input.connectionId,
        parkedAt: input.now,
        lastErrorCode: input.errorCode,
        leaseUntil: null,
      },
      eq(table.id, input.id),
    );
  }

  async unparkByConnection(connectionId: string, now: Date): Promise<number> {
    const rows = await this.updateIn(
      table,
      {
        parkedAt: null,
        lastErrorCode: null,
        attemptCount: 0,
        nextAttemptAt: now,
      },
      and(eq(table.connectionId, connectionId), isNotNull(table.parkedAt)),
    );
    return rows.length;
  }
}
