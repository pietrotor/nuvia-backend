import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, isNull, sql } from 'drizzle-orm';

import {
  CreateVerificationCodeData,
  VerificationCodeRepository,
} from '@domain/auth/repositories/verification-code.repository';
import { VerificationCode } from '@domain/auth/entities/verification-code.entity';
import { VerificationPurpose } from '@domain/auth/value-objects/verification-purpose.vo';
import { DatabaseErrorTranslator } from '@infrastructure/errors/database-error.translator';

import { DrizzleService } from '../drizzle/drizzle.service';
import { VerificationCodeMapper } from '../drizzle/mappers/verification-code.mapper';
import { verificationCodes } from '../drizzle/schema';

@Injectable()
export class DrizzleVerificationCodeRepository
  implements VerificationCodeRepository
{
  constructor(private readonly drizzle: DrizzleService) {}

  async create(data: CreateVerificationCodeData): Promise<VerificationCode> {
    try {
      const [created] = await this.drizzle.db
        .insert(verificationCodes)
        .values({
          userId: data.userId,
          tenantId: data.tenantId,
          purpose: data.purpose,
          channel: data.channel,
          destination: data.destination,
          codeHash: data.codeHash,
          maxAttempts: data.maxAttempts,
          expiresAt: data.expiresAt,
          requestIp: data.requestIp ?? null,
        })
        .returning();

      return VerificationCodeMapper.toDomain(created);
    } catch (error) {
      throw DatabaseErrorTranslator.toDomain(error);
    }
  }

  async findActiveByUserAndPurpose(
    userId: string,
    purpose: VerificationPurpose,
  ): Promise<VerificationCode | null> {
    const [row] = await this.drizzle.db
      .select()
      .from(verificationCodes)
      .where(
        and(
          eq(verificationCodes.userId, userId),
          eq(verificationCodes.purpose, purpose),
          isNull(verificationCodes.consumedAt),
          isNull(verificationCodes.invalidatedAt),
          gte(verificationCodes.expiresAt, sql`now()`),
        ),
      )
      .orderBy(desc(verificationCodes.createdAt))
      .limit(1);

    return row ? VerificationCodeMapper.toDomain(row) : null;
  }

  async findLatestByUserAndPurpose(
    userId: string,
    purpose: VerificationPurpose,
  ): Promise<VerificationCode | null> {
    const [row] = await this.drizzle.db
      .select()
      .from(verificationCodes)
      .where(
        and(
          eq(verificationCodes.userId, userId),
          eq(verificationCodes.purpose, purpose),
        ),
      )
      .orderBy(desc(verificationCodes.createdAt))
      .limit(1);

    return row ? VerificationCodeMapper.toDomain(row) : null;
  }

  async findByResetTokenHash(
    resetTokenHash: string,
  ): Promise<VerificationCode | null> {
    const [row] = await this.drizzle.db
      .select()
      .from(verificationCodes)
      .where(eq(verificationCodes.resetTokenHash, resetTokenHash))
      .limit(1);

    return row ? VerificationCodeMapper.toDomain(row) : null;
  }

  async incrementAttempts(id: string): Promise<VerificationCode | null> {
    try {
      const [updated] = await this.drizzle.db
        .update(verificationCodes)
        .set({ attempts: sql`${verificationCodes.attempts} + 1` })
        .where(eq(verificationCodes.id, id))
        .returning();

      return updated ? VerificationCodeMapper.toDomain(updated) : null;
    } catch (error) {
      throw DatabaseErrorTranslator.toDomain(error);
    }
  }

  async markVerified(
    id: string,
    data: {
      verifiedAt: Date;
      resetTokenHash: string;
      resetTokenExpiresAt: Date;
    },
  ): Promise<VerificationCode | null> {
    try {
      const [updated] = await this.drizzle.db
        .update(verificationCodes)
        .set({
          verifiedAt: data.verifiedAt,
          resetTokenHash: data.resetTokenHash,
          resetTokenExpiresAt: data.resetTokenExpiresAt,
        })
        .where(eq(verificationCodes.id, id))
        .returning();

      return updated ? VerificationCodeMapper.toDomain(updated) : null;
    } catch (error) {
      throw DatabaseErrorTranslator.toDomain(error);
    }
  }

  async consume(
    id: string,
    consumedAt: Date,
  ): Promise<VerificationCode | null> {
    try {
      const [updated] = await this.drizzle.db
        .update(verificationCodes)
        .set({ consumedAt })
        .where(eq(verificationCodes.id, id))
        .returning();

      return updated ? VerificationCodeMapper.toDomain(updated) : null;
    } catch (error) {
      throw DatabaseErrorTranslator.toDomain(error);
    }
  }

  async invalidateActiveForUser(
    userId: string,
    purpose: VerificationPurpose,
    invalidatedAt: Date,
  ): Promise<void> {
    try {
      await this.drizzle.db
        .update(verificationCodes)
        .set({ invalidatedAt })
        .where(
          and(
            eq(verificationCodes.userId, userId),
            eq(verificationCodes.purpose, purpose),
            isNull(verificationCodes.consumedAt),
            isNull(verificationCodes.invalidatedAt),
          ),
        );
    } catch (error) {
      throw DatabaseErrorTranslator.toDomain(error);
    }
  }

  async invalidate(id: string, invalidatedAt: Date): Promise<void> {
    try {
      await this.drizzle.db
        .update(verificationCodes)
        .set({ invalidatedAt })
        .where(eq(verificationCodes.id, id));
    } catch (error) {
      throw DatabaseErrorTranslator.toDomain(error);
    }
  }

  async countCreatedSince(
    userId: string,
    purpose: VerificationPurpose,
    since: Date,
  ): Promise<number> {
    const [row] = await this.drizzle.db
      .select({ total: count() })
      .from(verificationCodes)
      .where(
        and(
          eq(verificationCodes.userId, userId),
          eq(verificationCodes.purpose, purpose),
          gte(verificationCodes.createdAt, since),
        ),
      );

    return Number(row?.total ?? 0);
  }
}
