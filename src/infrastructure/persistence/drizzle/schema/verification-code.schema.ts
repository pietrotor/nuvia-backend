import {
  index,
  integer,
  pgEnum,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { tenants } from './tenant.schema';
import { users } from './user.schema';

export const verificationPurposeEnum = pgEnum('verification_purpose', [
  'password_reset',
]);

export const verificationChannelEnum = pgEnum('verification_channel', [
  'email',
  'whatsapp',
]);

export const verificationCodes = pgTable(
  'verification_codes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // Null only for superadmin, matching users.tenant_id.
    tenantId: uuid('tenant_id').references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    purpose: verificationPurposeEnum('purpose').notNull(),
    channel: verificationChannelEnum('channel').notNull(),
    destination: varchar('destination', { length: 255 }).notNull(),
    codeHash: varchar('code_hash', { length: 128 }).notNull(),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    resetTokenHash: varchar('reset_token_hash', { length: 128 }),
    resetTokenExpiresAt: timestamp('reset_token_expires_at', {
      withTimezone: true,
    }),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    invalidatedAt: timestamp('invalidated_at', { withTimezone: true }),
    requestIp: varchar('request_ip', { length: 45 }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('verification_code_user_purpose_created_idx').on(
      t.userId,
      t.purpose,
      t.createdAt,
    ),
    uniqueIndex('verification_code_reset_token_hash_uidx').on(t.resetTokenHash),
  ],
);

export type VerificationCodeSchema = typeof verificationCodes.$inferSelect;
export type NewVerificationCodeSchema = typeof verificationCodes.$inferInsert;
