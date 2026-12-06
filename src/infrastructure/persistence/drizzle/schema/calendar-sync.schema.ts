import { sql } from 'drizzle-orm';
import {
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { appointments } from './appointment.schema';
import { professionals } from './professional.schema';
import { tenants } from './tenant.schema';
import { users } from './user.schema';

export const calendarProviderEnum = pgEnum('calendar_provider', ['google']);

export const calendarConnectionStatusEnum = pgEnum(
  'calendar_connection_status',
  ['active', 'reauth_required', 'revoked'],
);

export const calendarConnections = pgTable(
  'calendar_connections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    professionalId: uuid('professional_id')
      .notNull()
      .references(() => professionals.id, { onDelete: 'restrict' }),
    provider: calendarProviderEnum('provider').notNull(),
    accountEmail: varchar('account_email', { length: 320 }).notNull(),
    calendarId: varchar('calendar_id', { length: 255 })
      .notNull()
      .default('primary'),
    // AES-GCM payload of the refresh token. Never read outside infrastructure.
    sealedCredential: text('sealed_credential').notNull(),
    credentialKeyVersion: integer('credential_key_version').notNull(),
    status: calendarConnectionStatusEnum('status').notNull().default('active'),
    connectedByUserId: uuid('connected_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    connectedAt: timestamp('connected_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    lastErrorCode: varchar('last_error_code', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('calendar_connections_tenant_id_uq').on(t.tenantId, t.id),
    // One live connection per professional; a revoked one stays as history.
    uniqueIndex('calendar_connections_professional_current_uq')
      .on(t.tenantId, t.professionalId)
      .where(sql`${t.status} <> 'revoked'`),
    index('calendar_connections_tenant_idx').on(t.tenantId),
  ],
);

export const appointmentCalendarEvents = pgTable(
  'appointment_calendar_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    appointmentId: uuid('appointment_id')
      .notNull()
      .references(() => appointments.id, { onDelete: 'restrict' }),
    // Where the event lives right now (null until the first successful sync).
    connectionId: uuid('connection_id'),
    professionalId: uuid('professional_id').references(() => professionals.id, {
      onDelete: 'restrict',
    }),
    externalCalendarId: varchar('external_calendar_id', { length: 255 }),
    externalEventId: varchar('external_event_id', { length: 255 }),
    requestedVersion: integer('requested_version').notNull().default(0),
    syncedVersion: integer('synced_version').notNull().default(0),
    attemptCount: integer('attempt_count').notNull().default(0),
    nextAttemptAt: timestamp('next_attempt_at', {
      withTimezone: true,
    }).notNull(),
    leaseUntil: timestamp('lease_until', { withTimezone: true }),
    parkedAt: timestamp('parked_at', { withTimezone: true }),
    lastErrorCode: varchar('last_error_code', { length: 64 }),
    syncedAt: timestamp('synced_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('appointment_calendar_events_tenant_id_uq').on(
      t.tenantId,
      t.id,
    ),
    uniqueIndex('appointment_calendar_events_appointment_uq').on(
      t.tenantId,
      t.appointmentId,
    ),
    foreignKey({
      name: 'appointment_calendar_events_connection_fk',
      columns: [t.tenantId, t.connectionId],
      foreignColumns: [calendarConnections.tenantId, calendarConnections.id],
    }).onDelete('restrict'),
    index('appointment_calendar_events_pending_idx')
      .on(t.tenantId, t.nextAttemptAt)
      .where(
        sql`${t.requestedVersion} > ${t.syncedVersion} and ${t.parkedAt} is null`,
      ),
    index('appointment_calendar_events_pending_unscoped_idx')
      .on(t.nextAttemptAt)
      .where(
        sql`${t.requestedVersion} > ${t.syncedVersion} and ${t.parkedAt} is null`,
      ),
    index('appointment_calendar_events_connection_idx').on(
      t.tenantId,
      t.connectionId,
    ),
  ],
);

export type CalendarConnectionSchema = typeof calendarConnections.$inferSelect;
export type AppointmentCalendarEventSchema =
  typeof appointmentCalendarEvents.$inferSelect;
