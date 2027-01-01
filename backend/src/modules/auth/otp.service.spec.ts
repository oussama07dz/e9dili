import { Test, TestingModule } from '@nestjs/testing';
import { VerificationPurpose } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  OtpService,
  OTP_DAILY_CAP,
  OTP_EXPIRES_MINUTES,
  OTP_HOURLY_CAP,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  type IssueOtpFailure,
  type IssueOtpSuccess,
} from './otp.service';

describe('OtpService Unit Tests', () => {
  let service: OtpService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      verificationCode: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn(),
        create: jest.fn(),
      },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OtpService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<OtpService>(OtpService);
  });

  describe('generateNumericOtp / hashOtpCode / verifyOtpHash', () => {
    it('should generate a zero-padded 6-digit numeric OTP', () => {
      for (let i = 0; i < 20; i++) {
        const otp = service.generateNumericOtp();
        expect(otp).toMatch(/^\d{6}$/);
      }
    });

    it('should produce domain-separated HMAC hashes and verify with timingSafeEqual', () => {
      const code = '042918';
      const hash = service.hashOtpCode(
        code,
        'user-1',
        VerificationPurpose.EMAIL_VERIFICATION,
        'User@Example.com ',
      );

      expect(hash).toMatch(/^[0-9a-f]{64}$/);
      expect(
        service.verifyOtpHash(
          code,
          hash,
          'user-1',
          VerificationPurpose.EMAIL_VERIFICATION,
          'user@example.com',
        ),
      ).toBe(true);

      // Different code, user, purpose, or email must fail
      expect(
        service.verifyOtpHash(
          '042919',
          hash,
          'user-1',
          VerificationPurpose.EMAIL_VERIFICATION,
          'user@example.com',
        ),
      ).toBe(false);
      expect(
        service.verifyOtpHash(
          code,
          hash,
          'user-2',
          VerificationPurpose.EMAIL_VERIFICATION,
          'user@example.com',
        ),
      ).toBe(false);
      expect(
        service.verifyOtpHash(
          code,
          hash,
          'user-1',
          VerificationPurpose.PASSWORD_RESET,
          'user@example.com',
        ),
      ).toBe(false);
      expect(
        service.verifyOtpHash(
          code,
          hash,
          'user-1',
          VerificationPurpose.EMAIL_VERIFICATION,
          'other@example.com',
        ),
      ).toBe(false);
      expect(
        service.verifyOtpHash(
          code,
          'not-a-valid-hex-hash',
          'user-1',
          VerificationPurpose.EMAIL_VERIFICATION,
          'user@example.com',
        ),
      ).toBe(false);
    });
  });

  describe('issueVerificationCode', () => {
    it('should invalidate previous unused codes and insert a new hashed row', async () => {
      prisma.verificationCode.findMany
        .mockResolvedValueOnce([]) // daily
        .mockResolvedValueOnce([]); // hourly
      prisma.verificationCode.findFirst.mockResolvedValueOnce(null); // cooldown
      prisma.verificationCode.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.verificationCode.create.mockImplementationOnce(async ({ data }: any) => ({
        id: 'otp-row-1',
        expiresAt: data.expiresAt,
      }));

      const result = await service.issueVerificationCode(
        'user-1',
        '  Test@Example.COM ',
        VerificationPurpose.EMAIL_VERIFICATION,
      );

      expect(result.issued).toBe(true);
      const issuedOk = result as IssueOtpSuccess;
      expect(issuedOk.code).toMatch(/^\d{6}$/);
      expect(issuedOk.expiresMinutes).toBe(OTP_EXPIRES_MINUTES);
      expect(prisma.verificationCode.updateMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
          purpose: VerificationPurpose.EMAIL_VERIFICATION,
          consumedAt: null,
        },
        data: { consumedAt: expect.any(Date) },
      });

      const createArgs = prisma.verificationCode.create.mock.calls[0][0];
      expect(createArgs.data.email).toBe('test@example.com');
      expect(createArgs.data.codeHash).not.toBe(issuedOk.code);
      expect(createArgs.data.codeHash).toMatch(/^[0-9a-f]{64}$/);
      expect(createArgs.data.maxAttempts).toBe(OTP_MAX_ATTEMPTS);
    });

    it('should enforce 60-second resend cooldown and return retryAfterSeconds', async () => {
      const twentySecondsAgo = new Date(Date.now() - 20_000);
      prisma.verificationCode.findMany
        .mockResolvedValueOnce([{ createdAt: twentySecondsAgo }]) // daily
        .mockResolvedValueOnce([{ createdAt: twentySecondsAgo }]); // hourly
      prisma.verificationCode.findFirst.mockResolvedValueOnce({ createdAt: twentySecondsAgo });

      const result = await service.issueVerificationCode(
        'user-1',
        'user@example.com',
        VerificationPurpose.EMAIL_VERIFICATION,
      );

      expect(result.issued).toBe(false);
      const failure = result as IssueOtpFailure;
      expect(failure.reason).toBe('COOLDOWN');
      expect(failure.retryAfterSeconds).toBeGreaterThanOrEqual(1);
      expect(failure.retryAfterSeconds).toBeLessThanOrEqual(OTP_RESEND_COOLDOWN_SECONDS);
      expect(prisma.verificationCode.create).not.toHaveBeenCalled();
    });

    it('should enforce hourly cap', async () => {
      const now = Date.now();
      const rows = Array.from({ length: OTP_HOURLY_CAP }, (_, i) => ({
        createdAt: new Date(now - (50 - i * 5) * 60_000),
      }));
      prisma.verificationCode.findMany
        .mockResolvedValueOnce(rows) // daily
        .mockResolvedValueOnce(rows); // hourly

      const result = await service.issueVerificationCode(
        'user-1',
        'user@example.com',
        VerificationPurpose.EMAIL_VERIFICATION,
      );

      expect(result.issued).toBe(false);
      const failure = result as IssueOtpFailure;
      expect(failure.reason).toBe('HOURLY_LIMIT');
      expect(failure.retryAfterSeconds).toBeGreaterThan(0);
      expect(prisma.verificationCode.create).not.toHaveBeenCalled();
    });

    it('should enforce daily cap', async () => {
      const now = Date.now();
      const rows = Array.from({ length: OTP_DAILY_CAP }, (_, i) => ({
        createdAt: new Date(now - (20 - i) * 60 * 60_000),
      }));
      prisma.verificationCode.findMany.mockResolvedValueOnce(rows); // daily

      const result = await service.issueVerificationCode(
        'user-1',
        'user@example.com',
        VerificationPurpose.EMAIL_VERIFICATION,
      );

      expect(result.issued).toBe(false);
      const failure = result as IssueOtpFailure;
      expect(failure.reason).toBe('DAILY_LIMIT');
      expect(failure.retryAfterSeconds).toBeGreaterThan(0);
      expect(prisma.verificationCode.create).not.toHaveBeenCalled();
    });
  });

  describe('consumeVerificationCode', () => {
    it('should consume valid code atomically using conditional updateMany', async () => {
      const code = '654321';
      const codeHash = service.hashOtpCode(
        code,
        'user-1',
        VerificationPurpose.EMAIL_VERIFICATION,
        'user@example.com',
      );
      prisma.verificationCode.findFirst.mockResolvedValueOnce({
        id: 'otp-1',
        userId: 'user-1',
        email: 'user@example.com',
        purpose: VerificationPurpose.EMAIL_VERIFICATION,
        codeHash,
        expiresAt: new Date(Date.now() + 10 * 60_000),
        attempts: 0,
        maxAttempts: 5,
        consumedAt: null,
      });
      prisma.verificationCode.updateMany.mockResolvedValueOnce({ count: 1 });

      const result = await service.consumeVerificationCode(
        'user-1',
        'user@example.com',
        VerificationPurpose.EMAIL_VERIFICATION,
        code,
      );

      expect(result).toEqual({ consumed: true, recordId: 'otp-1' });
      expect(prisma.verificationCode.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'otp-1',
          consumedAt: null,
          attempts: { lt: 5 },
          expiresAt: { gt: expect.any(Date) },
        },
        data: { consumedAt: expect.any(Date) },
      });
    });

    it('should return ALREADY_CONSUMED when conditional updateMany updates 0 rows (replay race)', async () => {
      const code = '654321';
      const codeHash = service.hashOtpCode(
        code,
        'user-1',
        VerificationPurpose.EMAIL_VERIFICATION,
        'user@example.com',
      );
      prisma.verificationCode.findFirst.mockResolvedValueOnce({
        id: 'otp-1',
        codeHash,
        expiresAt: new Date(Date.now() + 10 * 60_000),
        attempts: 0,
        maxAttempts: 5,
        consumedAt: null,
      });
      prisma.verificationCode.updateMany.mockResolvedValueOnce({ count: 0 });

      const result = await service.consumeVerificationCode(
        'user-1',
        'user@example.com',
        VerificationPurpose.EMAIL_VERIFICATION,
        code,
      );

      expect(result).toEqual({ consumed: false, reason: 'ALREADY_CONSUMED' });
    });

    it('should increment attempts atomically on mismatch and report remainingAttempts', async () => {
      const codeHash = service.hashOtpCode(
        '111111',
        'user-1',
        VerificationPurpose.EMAIL_VERIFICATION,
        'user@example.com',
      );
      prisma.verificationCode.findFirst.mockResolvedValueOnce({
        id: 'otp-1',
        codeHash,
        expiresAt: new Date(Date.now() + 10 * 60_000),
        attempts: 1,
        maxAttempts: 5,
        consumedAt: null,
      });
      prisma.verificationCode.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.verificationCode.findUnique.mockResolvedValueOnce({
        attempts: 2,
        maxAttempts: 5,
        consumedAt: null,
      });

      const result = await service.consumeVerificationCode(
        'user-1',
        'user@example.com',
        VerificationPurpose.EMAIL_VERIFICATION,
        '999999',
      );

      expect(prisma.verificationCode.updateMany).toHaveBeenCalledWith({
        where: { id: 'otp-1', consumedAt: null, attempts: { lt: 5 } },
        data: { attempts: { increment: 1 } },
      });
      expect(result).toEqual({
        consumed: false,
        reason: 'INVALID_CODE',
        remainingAttempts: 3,
      });
    });

    it('should return MAX_ATTEMPTS on the 5th invalid attempt (lockout)', async () => {
      const codeHash = service.hashOtpCode(
        '111111',
        'user-1',
        VerificationPurpose.EMAIL_VERIFICATION,
        'user@example.com',
      );
      prisma.verificationCode.findFirst.mockResolvedValueOnce({
        id: 'otp-1',
        codeHash,
        expiresAt: new Date(Date.now() + 10 * 60_000),
        attempts: 4,
        maxAttempts: 5,
        consumedAt: null,
      });
      prisma.verificationCode.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.verificationCode.findUnique.mockResolvedValueOnce({
        attempts: 5,
        maxAttempts: 5,
        consumedAt: null,
      });

      const result = await service.consumeVerificationCode(
        'user-1',
        'user@example.com',
        VerificationPurpose.EMAIL_VERIFICATION,
        '999999',
      );

      expect(result).toEqual({
        consumed: false,
        reason: 'MAX_ATTEMPTS',
        remainingAttempts: 0,
      });
    });

    it('should reject already-locked code without comparing hash', async () => {
      prisma.verificationCode.findFirst.mockResolvedValueOnce({
        id: 'otp-1',
        codeHash: 'a'.repeat(64),
        expiresAt: new Date(Date.now() + 10 * 60_000),
        attempts: 5,
        maxAttempts: 5,
        consumedAt: null,
      });

      const result = await service.consumeVerificationCode(
        'user-1',
        'user@example.com',
        VerificationPurpose.EMAIL_VERIFICATION,
        '111111',
      );

      expect(result).toEqual({
        consumed: false,
        reason: 'MAX_ATTEMPTS',
        remainingAttempts: 0,
      });
      expect(prisma.verificationCode.updateMany).not.toHaveBeenCalled();
    });

    it('should reject expired code', async () => {
      prisma.verificationCode.findFirst.mockResolvedValueOnce({
        id: 'otp-1',
        codeHash: 'a'.repeat(64),
        expiresAt: new Date(Date.now() - 1_000),
        attempts: 0,
        maxAttempts: 5,
        consumedAt: null,
      });

      const result = await service.consumeVerificationCode(
        'user-1',
        'user@example.com',
        VerificationPurpose.EMAIL_VERIFICATION,
        '111111',
      );

      expect(result).toEqual({ consumed: false, reason: 'EXPIRED' });
    });

    it('should return NOT_FOUND when no active row exists', async () => {
      prisma.verificationCode.findFirst.mockResolvedValueOnce(null);

      const result = await service.consumeVerificationCode(
        'user-1',
        'user@example.com',
        VerificationPurpose.EMAIL_VERIFICATION,
        '111111',
      );

      expect(result).toEqual({ consumed: false, reason: 'NOT_FOUND' });
    });
  });
});
