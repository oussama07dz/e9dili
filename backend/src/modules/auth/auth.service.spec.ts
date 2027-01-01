import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { OtpService } from './otp.service';
import { JwtStrategy } from './jwt.strategy';
import { PrismaService } from '../../database/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { NotificationsService } from '../notifications/notifications.service';
import {
  ConflictException,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  UnauthorizedException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserRole, VerificationPurpose } from '@prisma/client';
import { computePasswordVersion } from '../../common/utils/env.util';

describe('AuthService Profile & Security Unit Tests', () => {
  let service: AuthService;
  let prisma: any;
  let jwtService: any;
  let notificationsService: any;
  let otpService: any;
  const origGoogleClientId = process.env.GOOGLE_CLIENT_ID;

  beforeEach(async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-google-client-id';

    prisma = {
      user: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      commune: { findUnique: jest.fn(), findMany: jest.fn() },
      service: { findMany: jest.fn() },
      serviceRequest: { count: jest.fn().mockResolvedValue(0) },
      proProfile: { create: jest.fn() },
      walletTransaction: { create: jest.fn() },
      proService: { createMany: jest.fn() },
      proCommuneCoverage: { createMany: jest.fn() },
      verificationCode: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn(),
        create: jest.fn(),
      },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    jwtService = {
      sign: jest.fn().mockReturnValue('mock_jwt_token'),
      verify: jest.fn(),
    };

    notificationsService = {
      sendEmail: jest.fn().mockResolvedValue(true),
      sendVerificationOtpEmail: jest.fn().mockResolvedValue(true),
      sendPasswordResetOtpEmail: jest.fn().mockResolvedValue(true),
    };

    otpService = {
      issueVerificationCode: jest.fn().mockResolvedValue({
        issued: true,
        id: 'otp-1',
        code: '123456',
        expiresAt: new Date(Date.now() + 15 * 60_000),
        expiresMinutes: 15,
      }),
      consumeVerificationCode: jest.fn().mockResolvedValue({
        consumed: true,
        recordId: 'otp-1',
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
        { provide: NotificationsService, useValue: notificationsService },
        { provide: OtpService, useValue: otpService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  afterAll(() => {
    if (origGoogleClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = origGoogleClientId;
  });

  describe('updateProfile', () => {
    it('should update user profile with normalized Algerian phone number', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.user.update.mockResolvedValue({
        id: 'user-uuid-1',
        fullName: 'Youcef Benali',
        email: 'youcef@example.com',
        emailVerifiedAt: null,
        phoneNumber: '+213555123456',
        role: 'CUSTOMER',
        languagePref: 'ar',
        avatarUrl: 'https://example.com/avatar.jpg',
        proProfile: null,
      });

      const result = await service.updateProfile('user-uuid-1', {
        fullName: 'Youcef Benali',
        phoneNumber: '0555123456',
        languagePref: 'ar',
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-uuid-1' },
        data: {
          fullName: 'Youcef Benali',
          phoneNumber: '+213555123456',
          languagePref: 'ar',
        },
        include: { proProfile: true },
      });
      expect(result.phoneNumber).toBe('+213555123456');
      expect(result.emailVerified).toBe(false);
      expect(result.emailVerifiedAt).toBeNull();
    });

    it('should reject update if phone number belongs to another user', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: 'other-user-uuid',
        phoneNumber: '+213555123456',
      });

      await expect(
        service.updateProfile('user-uuid-1', {
          phoneNumber: '0555123456',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('googleAuth hardening', () => {
    it('should reject googleAuth when GOOGLE_CLIENT_ID is unset', async () => {
      delete process.env.GOOGLE_CLIENT_ID;
      await expect(service.googleAuth({ idToken: 'fake-token' })).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should refuse linking existing email account when email_verified is false', async () => {
      (service as any).googleClient = {
        verifyIdToken: jest.fn().mockResolvedValue({
          getPayload: () => ({
            email: 'victim@example.com',
            email_verified: false,
            name: 'Attacker',
            sub: 'google-sub-attacker',
          }),
        }),
      };

      prisma.user.findFirst
        .mockResolvedValueOnce(null) // by googleId
        .mockResolvedValueOnce({ id: 'victim-id', email: 'victim@example.com' }); // by email

      await expect(service.googleAuth({ idToken: 'tok' })).rejects.toThrow(UnauthorizedException);
    });

    it('should block upgrading CUSTOMER with existing requests to PRO via Google OAuth', async () => {
      (service as any).googleClient = {
        verifyIdToken: jest.fn().mockResolvedValue({
          getPayload: () => ({
            email: 'cust@example.com',
            email_verified: true,
            name: 'Customer',
            sub: 'google-sub-123',
          }),
        }),
      };

      prisma.user.findFirst.mockResolvedValue({
        id: 'user-uuid-existing',
        fullName: 'Customer',
        email: 'cust@example.com',
        googleId: 'google-sub-123',
        role: UserRole.CUSTOMER,
        isActive: true,
        proProfile: null,
      });
      prisma.serviceRequest.count.mockResolvedValue(2);

      await expect(
        service.googleAuth({ idToken: 'tok', role: 'PRO' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should upgrade verified CUSTOMER without requests to PRO', async () => {
      (service as any).googleClient = {
        verifyIdToken: jest.fn().mockResolvedValue({
          getPayload: () => ({
            email: 'testpro@example.com',
            email_verified: true,
            name: 'Test Pro',
            sub: 'google-sub-123',
          }),
        }),
      };

      prisma.user.findFirst.mockResolvedValue({
        id: 'user-uuid-existing',
        fullName: 'Test Pro',
        email: 'testpro@example.com',
        googleId: 'google-sub-123',
        role: UserRole.CUSTOMER,
        isActive: true,
        proProfile: null,
      });
      prisma.serviceRequest.count.mockResolvedValue(0);
      const verifiedAt = new Date();
      prisma.user.update.mockResolvedValue({
        id: 'user-uuid-existing',
        fullName: 'Test Pro',
        email: 'testpro@example.com',
        emailVerifiedAt: verifiedAt,
        googleId: 'google-sub-123',
        role: UserRole.PRO,
        languagePref: 'fr',
        avatarUrl: null,
        phoneNumber: null,
        proProfile: null,
      });

      const res = await service.googleAuth({ idToken: 'mock_google_id_token', role: 'PRO' });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-uuid-existing' },
        data: expect.objectContaining({
          role: UserRole.PRO,
          emailVerifiedAt: expect.any(Date),
        }),
        include: { proProfile: true },
      });
      expect(res.user.role).toBe(UserRole.PRO);
      expect(res.user.languagePref).toBe('fr');
      expect(res.user.emailVerified).toBe(true);
      expect(res.user.emailVerifiedAt).toBeInstanceOf(Date);
      expect(otpService.issueVerificationCode).not.toHaveBeenCalled();
      expect(notificationsService.sendVerificationOtpEmail).not.toHaveBeenCalled();
    });

    it('should trim Google email and set emailVerifiedAt immediately on new account without sending OTP', async () => {
      (service as any).googleClient = {
        verifyIdToken: jest.fn().mockResolvedValue({
          getPayload: () => ({
            email: '  NewGoogle@Example.COM  ',
            email_verified: true,
            name: 'New Google User',
            sub: 'google-sub-new',
            picture: 'https://example.com/pic.png',
          }),
        }),
      };

      prisma.user.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      const verifiedDate = new Date();
      prisma.user.create.mockResolvedValue({
        id: 'google-new-1',
        fullName: 'New Google User',
        email: 'newgoogle@example.com',
        emailVerifiedAt: verifiedDate,
        googleId: 'google-sub-new',
        avatarUrl: 'https://example.com/pic.png',
        languagePref: 'ar',
        phoneNumber: null,
        role: UserRole.CUSTOMER,
        proProfile: null,
      });

      const res = await service.googleAuth({ idToken: 'tok' });

      expect(prisma.user.findFirst).toHaveBeenNthCalledWith(2, {
        where: { email: 'newgoogle@example.com' },
        include: { proProfile: true },
      });
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          email: 'newgoogle@example.com',
          emailVerifiedAt: expect.any(Date),
        }),
        include: { proProfile: true },
      });
      expect(res.user.emailVerified).toBe(true);
      expect(res.user.emailVerifiedAt).toEqual(verifiedDate);
      expect(res.user.languagePref).toBe('ar');
      expect(otpService.issueVerificationCode).not.toHaveBeenCalled();
    });

    it('should mark emailVerifiedAt when linking an existing unverified account via verified Google OAuth', async () => {
      (service as any).googleClient = {
        verifyIdToken: jest.fn().mockResolvedValue({
          getPayload: () => ({
            email: '  Existing@Example.COM ',
            email_verified: true,
            name: 'Existing User',
            sub: 'google-sub-link',
          }),
        }),
      };

      prisma.user.findFirst
        .mockResolvedValueOnce(null) // by googleId
        .mockResolvedValueOnce({
          id: 'existing-1',
          fullName: 'Existing User',
          email: 'existing@example.com',
          emailVerifiedAt: null,
          googleId: null,
          avatarUrl: null,
          languagePref: 'fr',
          role: UserRole.CUSTOMER,
          isActive: true,
          proProfile: null,
        });
      prisma.user.update.mockImplementation(async ({ data }: any) => ({
        id: 'existing-1',
        fullName: 'Existing User',
        email: 'existing@example.com',
        emailVerifiedAt: data.emailVerifiedAt,
        googleId: data.googleId,
        avatarUrl: null,
        languagePref: 'fr',
        phoneNumber: null,
        role: UserRole.CUSTOMER,
        proProfile: null,
      }));

      const res = await service.googleAuth({ idToken: 'tok' });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'existing-1' },
        data: expect.objectContaining({
          googleId: 'google-sub-link',
          emailVerifiedAt: expect.any(Date),
        }),
        include: { proProfile: true },
      });
      expect(res.user.emailVerified).toBe(true);
      expect(res.user.emailVerifiedAt).toBeInstanceOf(Date);
      expect(notificationsService.sendVerificationOtpEmail).not.toHaveBeenCalled();
    });

    it('should forbid OAuth escalation to ADMIN role', async () => {
      await expect(
        service.googleAuth({
          idToken: 'mock_google_id_token',
          role: 'ADMIN' as any,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('changePassword', () => {
    it('should reject changePassword for Google-only accounts without a local passwordHash', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'google-user-1',
        passwordHash: null,
      });

      await expect(
        service.changePassword('google-user-1', {
          currentPassword: 'anything',
          newPassword: 'NewPassword123!',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should successfully update password when current password matches', async () => {
      const hashedOldPassword = await bcrypt.hash('OldSecret123!', 10);
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        passwordHash: hashedOldPassword,
      });
      prisma.user.update.mockResolvedValue({});

      const result = await service.changePassword('user-uuid-1', {
        currentPassword: 'OldSecret123!',
        newPassword: 'NewSecret123!',
      });

      expect(result.success).toBe(true);
      expect(prisma.user.update).toHaveBeenCalled();
    });

    it('should reject password change if current password does not match', async () => {
      const hashedOldPassword = await bcrypt.hash('CorrectSecret123!', 10);
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        passwordHash: hashedOldPassword,
      });

      await expect(
        service.changePassword('user-uuid-1', {
          currentPassword: 'WrongPassword!',
          newPassword: 'NewSecret123!',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if user is not found', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.changePassword('non-existent-id', {
          currentPassword: 'OldPassword!',
          newPassword: 'NewPassword!',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('forgotPassword / resetPassword', () => {
    const genericForgotMessage =
      'If an account exists, a password reset code has been dispatched.';

    it.each(['ar', 'fr', 'en'])(
      'should issue PASSWORD_RESET OTP and send localized %s email',
      async (locale) => {
        prisma.user.findUnique.mockResolvedValue({
          id: 'user-1',
          email: 'user@example.com',
          languagePref: locale,
          isActive: true,
        });

        const res = await service.forgotPassword({ email: '  User@Example.COM  ' });

        expect(res).toEqual({
          success: true,
          message: genericForgotMessage,
        });
        expect(prisma.user.findUnique).toHaveBeenCalledWith({
          where: { email: 'user@example.com' },
          select: {
            id: true,
            email: true,
            languagePref: true,
            isActive: true,
          },
        });
        expect(otpService.issueVerificationCode).toHaveBeenCalledWith(
          'user-1',
          'user@example.com',
          VerificationPurpose.PASSWORD_RESET,
        );
        expect(notificationsService.sendPasswordResetOtpEmail).toHaveBeenCalledWith(
          'user@example.com',
          '123456',
          locale,
          15,
        );
        expect(notificationsService.sendEmail).not.toHaveBeenCalled();
        expect(jwtService.sign).not.toHaveBeenCalled();
        expect(JSON.stringify(res)).not.toContain('123456');
        expect((res as any).code).toBeUndefined();
        expect((res as any).codeHash).toBeUndefined();
      },
    );

    it('should return generic 200 on unknown email, disabled user, cooldown/cap, and transient email failure', async () => {
      prisma.user.findUnique.mockResolvedValueOnce(null);
      const unknownRes = await service.forgotPassword({ email: 'missing@example.com' });
      expect(unknownRes).toEqual({ success: true, message: genericForgotMessage });
      expect(otpService.issueVerificationCode).not.toHaveBeenCalled();

      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'disabled-1',
        email: 'disabled@example.com',
        languagePref: 'ar',
        isActive: false,
      });
      const disabledRes = await service.forgotPassword({ email: 'disabled@example.com' });
      expect(disabledRes).toEqual({ success: true, message: genericForgotMessage });
      expect(otpService.issueVerificationCode).not.toHaveBeenCalled();

      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'cooldown-1',
        email: 'cooldown@example.com',
        languagePref: 'fr',
        isActive: true,
      });
      otpService.issueVerificationCode.mockResolvedValueOnce({
        issued: false,
        reason: 'COOLDOWN',
        retryAfterSeconds: 45,
      });
      const cooldownRes = await service.forgotPassword({ email: 'cooldown@example.com' });
      expect(cooldownRes).toEqual({ success: true, message: genericForgotMessage });
      expect(notificationsService.sendPasswordResetOtpEmail).not.toHaveBeenCalled();

      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'capped-1',
        email: 'capped@example.com',
        languagePref: 'en',
        isActive: true,
      });
      otpService.issueVerificationCode.mockResolvedValueOnce({
        issued: false,
        reason: 'DAILY_LIMIT',
        retryAfterSeconds: 3600,
      });
      const cappedRes = await service.forgotPassword({ email: 'capped@example.com' });
      expect(cappedRes).toEqual({ success: true, message: genericForgotMessage });
      expect(notificationsService.sendPasswordResetOtpEmail).not.toHaveBeenCalled();

      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'fail-mail-1',
        email: 'fail@example.com',
        languagePref: 'fr',
        isActive: true,
      });
      notificationsService.sendPasswordResetOtpEmail.mockRejectedValueOnce(
        new Error('SMTP connection timeout'),
      );
      const emailErrRes = await service.forgotPassword({ email: 'fail@example.com' });
      expect(emailErrRes).toEqual({ success: true, message: genericForgotMessage });
      expect(JSON.stringify(emailErrRes)).not.toContain('123456');
    });

    it('should reset password via OTP atomically, set emailVerifiedAt if null, and invalidate other unused reset codes', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-otp-1',
        email: 'user@example.com',
        emailVerifiedAt: null,
        isActive: true,
      });
      prisma.user.update.mockResolvedValue({});
      prisma.verificationCode.updateMany.mockResolvedValue({ count: 2 });

      const res = await service.resetPassword({
        email: '  User@Example.COM ',
        code: '123456',
        newPassword: 'NewStrongPassword123!',
      });

      expect(res).toEqual({
        success: true,
        message: 'Password has been successfully updated',
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(otpService.consumeVerificationCode).toHaveBeenCalledWith(
        'user-otp-1',
        'user@example.com',
        VerificationPurpose.PASSWORD_RESET,
        '123456',
        prisma,
      );
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-otp-1' },
        data: {
          passwordHash: expect.any(String),
          emailVerifiedAt: expect.any(Date),
        },
      });
      const updatedHash = prisma.user.update.mock.calls[0][0].data.passwordHash;
      await expect(bcrypt.compare('NewStrongPassword123!', updatedHash)).resolves.toBe(true);
      expect(prisma.verificationCode.updateMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-otp-1',
          purpose: VerificationPurpose.PASSWORD_RESET,
          consumedAt: null,
        },
        data: {
          consumedAt: expect.any(Date),
        },
      });
    });

    it('should preserve existing emailVerifiedAt when resetting password via OTP', async () => {
      const existingVerifiedAt = new Date('2025-12-01T10:00:00.000Z');
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-otp-2',
        email: 'verified@example.com',
        emailVerifiedAt: existingVerifiedAt,
        isActive: true,
      });
      prisma.user.update.mockResolvedValue({});
      prisma.verificationCode.updateMany.mockResolvedValue({ count: 0 });

      await service.resetPassword({
        email: 'verified@example.com',
        code: '654321',
        newPassword: 'AnotherStrongPassword123!',
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-otp-2' },
        data: {
          passwordHash: expect.any(String),
          emailVerifiedAt: existingVerifiedAt,
        },
      });
    });

    it('should reject OTP reset replay with OTP_USED / OTP_INVALID and unknown/disabled users with OTP_INVALID', async () => {
      prisma.user.findUnique.mockResolvedValueOnce(null);
      try {
        await service.resetPassword({
          email: 'nobody@example.com',
          code: '123456',
          newPassword: 'NewStrongPassword123!',
        });
        fail('Expected BadRequestException');
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.getResponse()).toEqual(
          expect.objectContaining({ code: 'OTP_INVALID' }),
        );
      }

      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'disabled-1',
        email: 'disabled@example.com',
        emailVerifiedAt: null,
        isActive: false,
      });
      try {
        await service.resetPassword({
          email: 'disabled@example.com',
          code: '123456',
          newPassword: 'NewStrongPassword123!',
        });
        fail('Expected BadRequestException');
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.getResponse()).toEqual(
          expect.objectContaining({ code: 'OTP_INVALID' }),
        );
      }

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-otp-1',
        email: 'user@example.com',
        emailVerifiedAt: null,
        isActive: true,
      });
      otpService.consumeVerificationCode.mockResolvedValueOnce({
        consumed: false,
        reason: 'ALREADY_CONSUMED',
      });
      try {
        await service.resetPassword({
          email: 'user@example.com',
          code: '123456',
          newPassword: 'NewStrongPassword123!',
        });
        fail('Expected BadRequestException');
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.getResponse()).toEqual(
          expect.objectContaining({ code: 'OTP_USED' }),
        );
      }

      otpService.consumeVerificationCode.mockResolvedValueOnce({
        consumed: false,
        reason: 'NOT_FOUND',
      });
      try {
        await service.resetPassword({
          email: 'user@example.com',
          code: '123456',
          newPassword: 'NewStrongPassword123!',
        });
        fail('Expected BadRequestException');
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.getResponse()).toEqual(
          expect.objectContaining({ code: 'OTP_INVALID' }),
        );
      }
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('should map invalid, locked (429), and expired OTP failures accurately', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-otp-1',
        email: 'user@example.com',
        emailVerifiedAt: null,
        isActive: true,
      });

      otpService.consumeVerificationCode.mockResolvedValueOnce({
        consumed: false,
        reason: 'INVALID_CODE',
        remainingAttempts: 4,
      });
      try {
        await service.resetPassword({
          email: 'user@example.com',
          code: '000000',
          newPassword: 'NewStrongPassword123!',
        });
        fail('Expected BadRequestException');
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.getResponse()).toEqual(
          expect.objectContaining({
            message: 'Invalid reset code',
            code: 'OTP_INVALID',
            remainingAttempts: 4,
          }),
        );
      }

      otpService.consumeVerificationCode.mockResolvedValueOnce({
        consumed: false,
        reason: 'MAX_ATTEMPTS',
        remainingAttempts: 0,
      });
      try {
        await service.resetPassword({
          email: 'user@example.com',
          code: '000000',
          newPassword: 'NewStrongPassword123!',
        });
        fail('Expected HttpException 429');
      } catch (err: any) {
        expect(err).toBeInstanceOf(HttpException);
        expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
        expect(err.getResponse()).toEqual(
          expect.objectContaining({
            message: 'Too many invalid attempts. Please request a new reset code.',
            code: 'OTP_LOCKED',
            remainingAttempts: 0,
          }),
        );
      }

      otpService.consumeVerificationCode.mockResolvedValueOnce({
        consumed: false,
        reason: 'EXPIRED',
      });
      try {
        await service.resetPassword({
          email: 'user@example.com',
          code: '123456',
          newPassword: 'NewStrongPassword123!',
        });
        fail('Expected BadRequestException');
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.getResponse()).toEqual(
          expect.objectContaining({
            message: 'Reset code has expired. Please request a new code.',
            code: 'OTP_EXPIRED',
          }),
        );
      }

      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('should still support valid legacy HS256 link reset and set emailVerifiedAt if null', async () => {
      const oldHash = 'old-password-hash-v1';
      jwtService.verify.mockReturnValue({
        sub: 'user-legacy-1',
        purpose: 'pwd_reset',
        phf: computePasswordVersion(oldHash),
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-legacy-1',
        passwordHash: oldHash,
        emailVerifiedAt: null,
        isActive: true,
      });
      prisma.user.update.mockResolvedValue({});

      const res = await service.resetPassword({
        token: 'valid_legacy_jwt',
        newPassword: 'LegacyResetPassword123!',
      });

      expect(res).toEqual({
        success: true,
        message: 'Password has been successfully updated',
      });
      expect(jwtService.verify).toHaveBeenCalledWith('valid_legacy_jwt', {
        secret: expect.any(String),
        audience: 'eqdili-pwd-reset',
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-legacy-1' },
        data: {
          passwordHash: expect.any(String),
          emailVerifiedAt: expect.any(Date),
        },
      });
      expect(otpService.consumeVerificationCode).not.toHaveBeenCalled();
    });

    it('should reject replayed reset token when password hash fingerprint no longer matches', async () => {
      jwtService.verify.mockReturnValue({
        sub: 'user-1',
        purpose: 'pwd_reset',
        phf: 'stale_fingerprint',
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        passwordHash: 'new-hash-after-reset',
        emailVerifiedAt: null,
        isActive: true,
      });

      await expect(
        service.resetPassword({ token: 'replayed', newPassword: 'AnotherPassword123!' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject resetPassword when neither (email + code) nor token is provided', async () => {
      await expect(
        service.resetPassword({ newPassword: 'NewStrongPassword123!' }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.resetPassword({ email: 'user@example.com', newPassword: 'NewStrongPassword123!' }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.resetPassword({ code: '123456', newPassword: 'NewStrongPassword123!' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('register & atomic registerPro', () => {
    it('should reject registration with already registered phone number', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'existing-user-1',
        phoneNumber: '+213661234567',
      });

      await expect(
        service.register({
          fullName: 'Duplicate User',
          phoneNumber: '0661234567',
          password: 'Password123!',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should always register a CUSTOMER with normalized 9-digit Algerian phone', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'new-user-1',
        fullName: 'Amine Test',
        email: 'amine@example.com',
        phoneNumber: '+213661234567',
        role: UserRole.CUSTOMER,
        languagePref: 'ar',
        avatarUrl: null,
      });

      const res = await service.register({
        fullName: 'Amine Test',
        email: 'amine@example.com',
        phoneNumber: '661234567',
        password: 'Password123!',
        languagePref: 'ar',
      });

      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            role: UserRole.CUSTOMER,
            phoneNumber: '+213661234567',
            email: 'amine@example.com',
          }),
        }),
      );
      expect(res.user.id).toBe('new-user-1');
      expect(res.user.emailVerified).toBe(false);
      expect(res.user.emailVerifiedAt).toBeNull();
      expect(res.verificationEmailSent).toBe(true);
      expect(otpService.issueVerificationCode).toHaveBeenCalledWith(
        'new-user-1',
        'amine@example.com',
        VerificationPurpose.EMAIL_VERIFICATION,
      );
      expect(notificationsService.sendVerificationOtpEmail).toHaveBeenCalledWith(
        'amine@example.com',
        '123456',
        'ar',
        15,
      );
    });

    it('should skip OTP on phone-only signup', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'phone-user-1',
        fullName: 'Phone Only',
        email: null,
        emailVerifiedAt: null,
        phoneNumber: '+213661234567',
        role: UserRole.CUSTOMER,
        languagePref: 'fr',
        avatarUrl: null,
      });

      const res = await service.register({
        fullName: 'Phone Only',
        phoneNumber: '0661234567',
        password: 'Password123!',
      });

      expect(res.verificationEmailSent).toBe(false);
      expect(res.user.emailVerified).toBe(false);
      expect(res.user.emailVerifiedAt).toBeNull();
      expect(otpService.issueVerificationCode).not.toHaveBeenCalled();
      expect(notificationsService.sendVerificationOtpEmail).not.toHaveBeenCalled();
    });

    it('should not fail signup when verification email delivery fails transiently', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'new-user-2',
        fullName: 'Amine',
        email: 'amine2@example.com',
        emailVerifiedAt: null,
        phoneNumber: '+213661234568',
        role: UserRole.CUSTOMER,
        languagePref: 'en',
        avatarUrl: null,
      });
      notificationsService.sendVerificationOtpEmail.mockRejectedValueOnce(new Error('SMTP timeout'));

      const res = await service.register({
        fullName: 'Amine',
        email: 'amine2@example.com',
        phoneNumber: '0661234568',
        password: 'Password123!',
        languagePref: 'en',
      });

      expect(res.accessToken).toBe('mock_jwt_token');
      expect(res.verificationEmailSent).toBe(false);
      expect(res.user.emailVerified).toBe(false);
      expect(res.user.emailVerifiedAt).toBeNull();
    });

    it('should atomically create User, ProProfile, welcome bonus, and ProService on registerPro', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.commune.findUnique.mockResolvedValue({
        id: 1,
        wilayaCode: 7,
        latitude: 34.85,
        longitude: 5.72,
        isActive: true,
        wilaya: { code: 7, isActive: true },
      });
      prisma.service.findMany.mockResolvedValue([{ id: 'srv-1' }]);
      prisma.user.create.mockResolvedValue({
        id: 'pro-user-1',
        fullName: 'Karim',
        email: 'karim@example.com',
        phoneNumber: '+213661234567',
        role: UserRole.PRO,
        languagePref: 'ar',
        avatarUrl: null,
      });
      prisma.proProfile.create.mockResolvedValue({
        id: 'pro-profile-1',
        businessName: 'Clim Express',
        kycStatus: 'UNSUBMITTED',
        walletBalanceCredits: 100,
      });

      const res = await service.registerPro({
        fullName: 'Karim',
        email: 'karim@example.com',
        phoneNumber: '0661234567',
        password: 'Password123!',
        businessName: 'Clim Express',
        wilayaCode: 7,
        communeId: 1,
        serviceSlugs: ['reparation-climatiseur'],
      });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.walletTransaction.create).toHaveBeenCalled();
      expect(prisma.proService.createMany).toHaveBeenCalled();
      expect(res.user.role).toBe(UserRole.PRO);
      expect(res.proProfile.id).toBe('pro-profile-1');
      expect(res.verificationEmailSent).toBe(true);
      expect(res.user.emailVerified).toBe(false);
      expect(res.user.emailVerifiedAt).toBeNull();
      expect(otpService.issueVerificationCode).toHaveBeenCalledWith(
        'pro-user-1',
        'karim@example.com',
        VerificationPurpose.EMAIL_VERIFICATION,
      );
      expect(notificationsService.sendVerificationOtpEmail).toHaveBeenCalledWith(
        'karim@example.com',
        '123456',
        'ar',
        15,
      );
    });

    it('should skip OTP on phone-only registerPro', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.commune.findUnique.mockResolvedValue({
        id: 1,
        wilayaCode: 7,
        latitude: 34.85,
        longitude: 5.72,
        isActive: true,
        wilaya: { code: 7, isActive: true },
      });
      prisma.service.findMany.mockResolvedValue([{ id: 'srv-1' }]);
      prisma.user.create.mockResolvedValue({
        id: 'pro-user-2',
        fullName: 'Karim',
        email: null,
        emailVerifiedAt: null,
        phoneNumber: '+213661234567',
        role: UserRole.PRO,
        languagePref: 'fr',
        avatarUrl: null,
      });
      prisma.proProfile.create.mockResolvedValue({
        id: 'pro-profile-2',
        businessName: 'Clim Express',
        kycStatus: 'UNSUBMITTED',
        walletBalanceCredits: 100,
      });

      const res = await service.registerPro({
        fullName: 'Karim',
        phoneNumber: '0661234567',
        password: 'Password123!',
        businessName: 'Clim Express',
        wilayaCode: 7,
        communeId: 1,
        serviceSlugs: ['reparation-climatiseur'],
      });

      expect(res.verificationEmailSent).toBe(false);
      expect(res.user.emailVerified).toBe(false);
      expect(res.user.emailVerifiedAt).toBeNull();
      expect(otpService.issueVerificationCode).not.toHaveBeenCalled();
    });
  });

  describe('login hygiene & response shape', () => {
    it('should trim email identifier and return avatarUrl, emailVerified, emailVerifiedAt', async () => {
      const passwordHash = await bcrypt.hash('Secret123!', 10);
      const verifiedAt = new Date('2026-01-15T10:00:00.000Z');
      prisma.user.findFirst.mockResolvedValue({
        id: 'user-login-1',
        fullName: 'Login User',
        email: 'login@example.com',
        emailVerifiedAt: verifiedAt,
        phoneNumber: '+213661112233',
        role: UserRole.CUSTOMER,
        languagePref: 'ar',
        avatarUrl: 'https://example.com/avatar.png',
        isActive: true,
        passwordHash,
        proProfile: null,
      });

      const res = await service.login({
        identifier: '   Login@Example.COM   ',
        password: 'Secret123!',
      });

      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: { OR: [{ email: 'login@example.com' }] },
        include: { proProfile: true },
      });
      expect(res.user.avatarUrl).toBe('https://example.com/avatar.png');
      expect(res.user.emailVerified).toBe(true);
      expect(res.user.emailVerifiedAt).toEqual(verifiedAt);
    });
  });

  describe('verifyEmail & resendVerification', () => {
    it('should verify email atomically when authenticated with valid OTP', async () => {
      const verifiedNow = new Date();
      prisma.user.findUnique.mockResolvedValue({
        id: 'u-1',
        fullName: 'Test',
        email: 'test@example.com',
        emailVerifiedAt: null,
        phoneNumber: null,
        role: UserRole.CUSTOMER,
        languagePref: 'fr',
        avatarUrl: null,
        isActive: true,
        proProfile: null,
      });
      prisma.user.update.mockResolvedValue({
        id: 'u-1',
        fullName: 'Test',
        email: 'test@example.com',
        emailVerifiedAt: verifiedNow,
        phoneNumber: null,
        role: UserRole.CUSTOMER,
        languagePref: 'fr',
        avatarUrl: null,
        proProfile: null,
      });

      const res = await service.verifyEmail({ code: '123456' }, { id: 'u-1' });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(otpService.consumeVerificationCode).toHaveBeenCalledWith(
        'u-1',
        'test@example.com',
        VerificationPurpose.EMAIL_VERIFICATION,
        '123456',
        prisma,
      );
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u-1' },
        data: { emailVerifiedAt: expect.any(Date) },
        include: { proProfile: true },
      });
      expect(res.success).toBe(true);
      expect(res.alreadyVerified).toBe(false);
      expect(res.user?.emailVerified).toBe(true);
      expect(res.user?.emailVerifiedAt).toEqual(verifiedNow);
    });

    it('should return idempotent success when already verified (authenticated & unauthenticated)', async () => {
      const verifiedAt = new Date('2026-01-10T12:00:00.000Z');
      prisma.user.findUnique.mockResolvedValue({
        id: 'u-1',
        fullName: 'Verified User',
        email: 'verified@example.com',
        emailVerifiedAt: verifiedAt,
        phoneNumber: '+213661000111',
        role: UserRole.CUSTOMER,
        languagePref: 'fr',
        avatarUrl: null,
        isActive: true,
        proProfile: null,
      });

      const authRes = await service.verifyEmail({ code: '123456' }, { id: 'u-1' });
      expect(authRes.success).toBe(true);
      expect(authRes.alreadyVerified).toBe(true);
      expect((authRes as any).user.emailVerified).toBe(true);
      expect((authRes as any).user.emailVerifiedAt).toEqual(verifiedAt);
      expect(otpService.consumeVerificationCode).not.toHaveBeenCalled();

      const anonRes = await service.verifyEmail({
        email: 'verified@example.com',
        code: '123456',
      });
      expect(anonRes.success).toBe(true);
      expect(anonRes.alreadyVerified).toBe(true);
      expect((anonRes as any).user).toBeUndefined();
    });

    it('should throw 400 with remainingAttempts on invalid OTP and 429 when locked', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u-1',
        email: 'test@example.com',
        emailVerifiedAt: null,
        isActive: true,
      });

      otpService.consumeVerificationCode.mockResolvedValueOnce({
        consumed: false,
        reason: 'INVALID_CODE',
        remainingAttempts: 3,
      });

      try {
        await service.verifyEmail({ code: '000000' }, { id: 'u-1' });
        fail('Expected BadRequestException');
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.getResponse()).toEqual(
          expect.objectContaining({ code: 'OTP_INVALID', remainingAttempts: 3 }),
        );
      }

      otpService.consumeVerificationCode.mockResolvedValueOnce({
        consumed: false,
        reason: 'MAX_ATTEMPTS',
        remainingAttempts: 0,
      });

      try {
        await service.verifyEmail({ code: '000000' }, { id: 'u-1' });
        fail('Expected HttpException 429');
      } catch (err: any) {
        expect(err).toBeInstanceOf(HttpException);
        expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
        expect(err.getResponse()).toEqual(
          expect.objectContaining({ code: 'OTP_LOCKED', remainingAttempts: 0 }),
        );
      }
    });

    it('should throw 400 on expired or already-consumed OTP', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u-1',
        email: 'test@example.com',
        emailVerifiedAt: null,
        isActive: true,
      });

      otpService.consumeVerificationCode.mockResolvedValueOnce({
        consumed: false,
        reason: 'EXPIRED',
      });
      await expect(service.verifyEmail({ code: '123456' }, { id: 'u-1' })).rejects.toThrow(
        BadRequestException,
      );

      otpService.consumeVerificationCode.mockResolvedValueOnce({
        consumed: false,
        reason: 'ALREADY_CONSUMED',
      });
      await expect(service.verifyEmail({ code: '123456' }, { id: 'u-1' })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should return 429 with retryAfterSeconds on authenticated resend cooldown', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u-1',
        email: 'test@example.com',
        emailVerifiedAt: null,
        languagePref: 'ar',
        isActive: true,
      });
      otpService.issueVerificationCode.mockResolvedValueOnce({
        issued: false,
        reason: 'COOLDOWN',
        retryAfterSeconds: 42,
      });

      try {
        await service.resendVerification({}, { id: 'u-1' });
        fail('Expected HttpException 429');
      } catch (err: any) {
        expect(err).toBeInstanceOf(HttpException);
        expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
        expect(err.getResponse()).toEqual(
          expect.objectContaining({ code: 'COOLDOWN', retryAfterSeconds: 42 }),
        );
      }
    });

    it('should return generic 200 on unauthenticated resend when email is missing, verified, or on cooldown', async () => {
      prisma.user.findUnique.mockResolvedValueOnce(null);
      const notFoundRes = await service.resendVerification({ email: 'nobody@example.com' });
      expect(notFoundRes.success).toBe(true);
      expect(otpService.issueVerificationCode).not.toHaveBeenCalled();

      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'u-1',
        email: 'test@example.com',
        emailVerifiedAt: null,
        languagePref: 'fr',
        isActive: true,
      });
      otpService.issueVerificationCode.mockResolvedValueOnce({
        issued: false,
        reason: 'COOLDOWN',
        retryAfterSeconds: 50,
      });
      const cooldownRes = await service.resendVerification({ email: 'test@example.com' });
      expect(cooldownRes.success).toBe(true);
      expect(cooldownRes.message).toBe(notFoundRes.message);
      expect(notificationsService.sendVerificationOtpEmail).not.toHaveBeenCalled();
    });

    it('should never return plaintext OTP code or hash from resendVerification', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u-1',
        email: 'test@example.com',
        emailVerifiedAt: null,
        languagePref: 'en',
        isActive: true,
      });

      const res = await service.resendVerification({}, { id: 'u-1' });
      expect(res.success).toBe(true);
      expect(res.verificationEmailSent).toBe(true);
      expect(JSON.stringify(res)).not.toContain('123456');
      expect((res as any).code).toBeUndefined();
      expect((res as any).codeHash).toBeUndefined();
    });
  });

  describe('JwtStrategy validate (GET /auth/me shape)', () => {
    it('should include emailVerified and emailVerifiedAt on validated user', async () => {
      const strategy = new JwtStrategy(prisma);
      const verifiedAt = new Date('2026-02-01T08:30:00.000Z');
      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'u-me-1',
        fullName: 'Me User',
        email: 'me@example.com',
        emailVerifiedAt: verifiedAt,
        phoneNumber: '+213661998877',
        role: UserRole.CUSTOMER,
        languagePref: 'fr',
        avatarUrl: null,
        isActive: true,
        passwordHash: null,
        proProfile: null,
      });

      const validated = await strategy.validate({
        sub: 'u-me-1',
        email: 'me@example.com',
        role: UserRole.CUSTOMER,
      });

      expect(validated.emailVerified).toBe(true);
      expect(validated.emailVerifiedAt).toEqual(verifiedAt);
      expect((validated as any).passwordHash).toBeUndefined();
    });
  });
});
