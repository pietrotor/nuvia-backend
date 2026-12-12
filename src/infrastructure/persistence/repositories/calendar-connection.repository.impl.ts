import { Injectable } from '@nestjs/common';
import { and, eq, ne } from 'drizzle-orm';

import { CalendarConnection } from '@domain/calendar-sync/entities/calendar-connection.entity';
import {
  CalendarConnectionRepository,
  CreateCalendarConnectionData,
} from '@domain/calendar-sync/repositories/calendar-connection.repository';
import { CalendarConnectionStatus } from '@domain/calendar-sync/value-objects/calendar-connection-status.vo';
import { DatabaseErrorTranslator } from '@infrastructure/errors/database-error.translator';
import { TenantContextService } from '@infrastructure/tenancy/tenant-context.service';

import { DrizzleService } from '../drizzle/drizzle.service';
import { CalendarConnectionMapper } from '../drizzle/mappers/calendar-connection.mapper';
import { calendarConnections } from '../drizzle/schema/calendar-sync.schema';
import { TenantScopedRepository } from './tenant-scoped.repository';

@Injectable()
export class DrizzleCalendarConnectionRepository
  extends TenantScopedRepository
  implements CalendarConnectionRepository
{
  constructor(drizzle: DrizzleService, tenantContext: TenantContextService) {
    super(drizzle, tenantContext);
  }

  async create(
    data: CreateCalendarConnectionData,
  ): Promise<CalendarConnection> {
    try {
      const [row] = await this.insertInto(calendarConnections, {
        professionalId: data.professionalId,
        provider: data.provider,
        accountEmail: data.accountEmail,
        calendarId: data.calendarId,
        sealedCredential: data.credential.ciphertext,
        credentialKeyVersion: data.credential.keyVersion,
        status: CalendarConnectionStatus.ACTIVE,
        connectedByUserId: data.connectedByUserId,
        connectedAt: data.connectedAt,
      });
      return CalendarConnectionMapper.toDomain(row);
    } catch (error) {
      throw DatabaseErrorTranslator.toDomain(error);
    }
  }

  async save(connection: CalendarConnection): Promise<CalendarConnection> {
    const [row] = await this.updateIn(
      calendarConnections,
      {
        accountEmail: connection.accountEmail,
        sealedCredential: connection.credential.ciphertext,
        credentialKeyVersion: connection.credential.keyVersion,
        status: connection.status,
        connectedByUserId: connection.connectedByUserId,
        connectedAt: connection.connectedAt,
        revokedAt: connection.revokedAt,
        lastErrorCode: connection.lastErrorCode,
      },
      eq(calendarConnections.id, connection.id),
    );
    return CalendarConnectionMapper.toDomain(row);
  }

  async findById(id: string): Promise<CalendarConnection | null> {
    const [row] = await this.selectFrom(
      calendarConnections,
      eq(calendarConnections.id, id),
    );
    return row ? CalendarConnectionMapper.toDomain(row) : null;
  }

  async findCurrentByProfessional(
    professionalId: string,
  ): Promise<CalendarConnection | null> {
    const [row] = await this.selectFrom(
      calendarConnections,
      and(
        eq(calendarConnections.professionalId, professionalId),
        ne(calendarConnections.status, CalendarConnectionStatus.REVOKED),
      ),
    );
    return row ? CalendarConnectionMapper.toDomain(row) : null;
  }

  async findActiveByProfessional(
    professionalId: string,
  ): Promise<CalendarConnection | null> {
    const [row] = await this.selectFrom(
      calendarConnections,
      and(
        eq(calendarConnections.professionalId, professionalId),
        eq(calendarConnections.status, CalendarConnectionStatus.ACTIVE),
      ),
    );
    return row ? CalendarConnectionMapper.toDomain(row) : null;
  }
}
