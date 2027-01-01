import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { Prisma, VerificationPurpose } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { getResetTokenSecret } from '../../common/utils/env.util';

export const OTP_LENGTH = 6;
export const OTP_EXPIRES_MINUTES = 15;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_HOURLY_CAP = 5;
export const OTP_DAILY_CAP = 10;

const OTP_HMAC_DOMAIN = 'eqdili-otp-hmac-v1';
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i;

export interface IssueOtpOptions {
  ttlMinutes?: number;
  maxAttempts?: number;
  cooldownSeconds?: number;
  hourlyCap?: number;
  dailyCap?: number;
}

export interface IssueOtpSuccess {
  issued: true;
  id: string;
  code: string;
  expiresAt: Date;
  expiresMinutes: number;
}

export interface IssueOtpFailure {
  issued: false;
  reason: 'COOLDOWN' | 'HOURLY_LIMIT' | 'DAILY_LIMIT';
  retryAfterSeconds: number;
}

export type IssueOtpResult = IssueOtpSuccess | IssueOtpFailure;

export interface ConsumeOtpSuccess {
  consumed: true;
  recordId: string;
}

export interface ConsumeOtpFailure {
  consumed: false;
  reason:
    | 'NOT_FOUND'
    | 'EXPIRED'
    | 'MAX_ATTEMPTS'
    | 'INVALID_CODE'
    | 'ALREADY_CONSUMED';
  remainingAttempts?: number;
}

export type ConsumeOtpResult = ConsumeOtpSuccess | ConsumeOtpFailure;

@Injectable()
export class OtpService {
  constructor(private readonly prisma: PrismaService) {}

  private getOtpSecret(): string {
    return crypto
      .createHmac('sha256', getResetTokenSecret())
      .update(OTP_HMAC_DOMAIN)
      .digest('hex');
  }

  generateNumericOtp(): string {
    return crypto.randomInt(0, 1_000_000).toString().padStart(OTP_LENGTH, '0');
  }

  hashOtpCode(
    code: string,
    userId: string,
    purpose: VerificationPurpose,
    email: string,
  ): string {
    const normalizedEmail = email.toLowerCase().trim();
    const normalizedCode = code.trim();
    return crypto
      .createHmac('sha256', this.getOtpSecret())
      .update(`${OTP_HMAC_DOMAIN}:${purpose}:${userId}:${normalizedEmail}:${normalizedCode}`)
      .digest('hex');
  }

  verifyOtpHash(
    code: string,
    expectedHash: string,
    userId: string,
    purpose: VerificationPurpose,
    email: string,
  ): boolean {
    if (!code || !expectedHash || !SHA256_HEX_REGEX.test(expectedHash)) {
      return false;
    }
    const computedHex = this.hashOtpCode(code, userId, purpose, email);
    const computedBuf = Buffer.from(computedHex, 'hex');
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (computedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(computedBuf, expectedBuf);
  }

  async issueVerificationCode(
    userId: string,
    email: string,
    purpose: VerificationPurpose,
    opts?: IssueOtpOptions,
  ): Promise<IssueOtpResult> {
    const normalizedEmail = email.toLowerCase().trim();
    const ttlMinutes = opts?.ttlMinutes ?? OTP_EXPIRES_MINUTES;
    const maxAttempts = opts?.maxAttempts ?? OTP_MAX_ATTEMPTS;
    const cooldownSeconds = opts?.cooldownSeconds ?? OTP_RESEND_COOLDOWN_SECONDS;
    const hourlyCap = opts?.hourlyCap ?? OTP_HOURLY_CAP;
    const dailyCap = opts?.dailyCap ?? OTP_DAILY_CAP;
    const now = new Date();
    const nowMs = now.getTime();
    const scopeWhere = {
      purpose,
      OR: [{ userId }, { email: normalizedEmail }],
    };

    return this.prisma.$transaction(async (tx) => {
      // Check daily cap first so callers see the longest active limit
      if (dailyCap > 0) {
        const dailyRows = await tx.verificationCode.findMany({
          where: {
            ...scopeWhere,
            createdAt: { gte: new Date(nowMs - DAY_MS) },
          },
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true },
        });
        if (dailyRows.length >= dailyCap) {
          const retryAfterSeconds = Math.max(
            1,
            Math.ceil((dailyRows[0].createdAt.getTime() + DAY_MS - nowMs) / 1000),
          );
          return { issued: false, reason: 'DAILY_LIMIT', retryAfterSeconds };
        }
      }

      if (hourlyCap > 0) {
        const hourlyRows = await tx.verificationCode.findMany({
          where: {
            ...scopeWhere,
            createdAt: { gte: new Date(nowMs - HOUR_MS) },
          },
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true },
        });
        if (hourlyRows.length >= hourlyCap) {
          const retryAfterSeconds = Math.max(
            1,
            Math.ceil((hourlyRows[0].createdAt.getTime() + HOUR_MS - nowMs) / 1000),
          );
          return { issued: false, reason: 'HOURLY_LIMIT', retryAfterSeconds };
        }
      }

      if (cooldownSeconds > 0) {
        const latest = await tx.verificationCode.findFirst({
          where: scopeWhere,
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        });
        if (latest) {
          const cooldownMs = cooldownSeconds * 1000;
          const elapsedMs = nowMs - latest.createdAt.getTime();
          if (elapsedMs < cooldownMs) {
            const retryAfterSeconds = Math.max(
              1,
              Math.ceil((cooldownMs - elapsedMs) / 1000),
            );
            return { issued: false, reason: 'COOLDOWN', retryAfterSeconds };
          }
        }
      }

      // Invalidate any previously issued unused codes for this user & purpose
      await tx.verificationCode.updateMany({
        where: {
          userId,
          purpose,
          consumedAt: null,
        },
        data: {
          consumedAt: now,
        },
      });

      const code = this.generateNumericOtp();
      const codeHash = this.hashOtpCode(code, userId, purpose, normalizedEmail);
      const expiresAt = new Date(nowMs + ttlMinutes * 60 * 1000);

      const created = await tx.verificationCode.create({
        data: {
          userId,
          email: normalizedEmail,
          purpose,
          codeHash,
          expiresAt,
          attempts: 0,
          maxAttempts,
        },
        select: { id: true, expiresAt: true },
      });

      return {
        issued: true,
        id: created.id,
        code,
        expiresAt: created.expiresAt,
        expiresMinutes: ttlMinutes,
      };
    });
  }

  /**
   * Atomically validates and consumes the latest active verification code.
   * Returns a discriminated result instead of throwing so callers running inside
   * a Prisma transaction commit failed-attempt increments instead of rolling them back.
   */
  async consumeVerificationCode(
    userId: string,
    email: string,
    purpose: VerificationPurpose,
    code: string,
    txClient?: Prisma.TransactionClient,
  ): Promise<ConsumeOtpResult> {
    const run = async (tx: Prisma.TransactionClient): Promise<ConsumeOtpResult> => {
      const normalizedEmail = email.toLowerCase().trim();
      const now = new Date();

      const record = await tx.verificationCode.findFirst({
        where: {
          userId,
          email: normalizedEmail,
          purpose,
          consumedAt: null,
        },
        orderBy: { createdAt: 'desc' },
      });

      if (!record) {
        return { consumed: false, reason: 'NOT_FOUND' };
      }

      if (record.expiresAt.getTime() <= now.getTime()) {
        return { consumed: false, reason: 'EXPIRED' };
      }

      if (record.attempts >= record.maxAttempts) {
        return { consumed: false, reason: 'MAX_ATTEMPTS', remainingAttempts: 0 };
      }

      const isValid = this.verifyOtpHash(
        code,
        record.codeHash,
        userId,
        purpose,
        normalizedEmail,
      );

      if (!isValid) {
        const incremented = await tx.verificationCode.updateMany({
          where: {
            id: record.id,
            consumedAt: null,
            attempts: { lt: record.maxAttempts },
          },
          data: {
            attempts: { increment: 1 },
          },
        });

        const fresh = await tx.verificationCode.findUnique({
          where: { id: record.id },
          select: { attempts: true, maxAttempts: true, consumedAt: true },
        });

        if (incremented.count === 0) {
          if (fresh?.consumedAt) {
            return { consumed: false, reason: 'ALREADY_CONSUMED' };
          }
          return { consumed: false, reason: 'MAX_ATTEMPTS', remainingAttempts: 0 };
        }

        const currentAttempts = fresh?.attempts ?? record.attempts + 1;
        const maxAttempts = fresh?.maxAttempts ?? record.maxAttempts;
        const remainingAttempts = Math.max(0, maxAttempts - currentAttempts);

        if (remainingAttempts === 0) {
          return { consumed: false, reason: 'MAX_ATTEMPTS', remainingAttempts: 0 };
        }

        return { consumed: false, reason: 'INVALID_CODE', remainingAttempts };
      }

      const consumed = await tx.verificationCode.updateMany({
        where: {
          id: record.id,
          consumedAt: null,
          attempts: { lt: record.maxAttempts },
          expiresAt: { gt: now },
        },
        data: {
          consumedAt: now,
        },
      });

      if (consumed.count === 0) {
        return { consumed: false, reason: 'ALREADY_CONSUMED' };
      }

      return { consumed: true, recordId: record.id };
    };

    if (txClient) {
      return run(txClient);
    }

    return this.prisma.$transaction(async (tx) => run(tx));
  }
}
