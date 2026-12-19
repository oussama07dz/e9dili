import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '../../database/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { NotificationsService } from '../notifications/notifications.service';
import {
  ConflictException,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserRole } from '@prisma/client';

describe('AuthService Profile & Security Unit Tests', () => {
  let service: AuthService;
  let prisma: any;
  let jwtService: any;
  let notificationsService: any;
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
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    jwtService = {
      sign: jest.fn().mockReturnValue('mock_jwt_token'),
      verify: jest.fn(),
    };

    notificationsService = {
      sendEmail: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
        { provide: NotificationsService, useValue: notificationsService },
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
      prisma.user.update.mockResolvedValue({
        id: 'user-uuid-existing',
        fullName: 'Test Pro',
        email: 'testpro@example.com',
        googleId: 'google-sub-123',
        role: UserRole.PRO,
        proProfile: null,
      });

      const res = await service.googleAuth({ idToken: 'mock_google_id_token', role: 'PRO' });
      expect(res.user.role).toBe(UserRole.PRO);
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
    it('should escape HTML in forgotPassword email body and sign with distinct secret/audience', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        fullName: '<script>alert(1)</script>',
        email: 'user@example.com',
        languagePref: 'fr',
        passwordHash: 'hash-v1',
      });

      await service.forgotPassword({ email: 'user@example.com' });

      expect(jwtService.sign).toHaveBeenCalledWith(
        expect.objectContaining({ sub: 'user-1', purpose: 'pwd_reset', phf: expect.any(String) }),
        expect.objectContaining({ secret: expect.any(String), audience: 'eqdili-pwd-reset' }),
      );
      const htmlBody = notificationsService.sendEmail.mock.calls[0][2];
      expect(htmlBody).not.toContain('<script>');
      expect(htmlBody).toContain('&lt;script&gt;');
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
        isActive: true,
      });

      await expect(
        service.resetPassword({ token: 'replayed', newPassword: 'AnotherPassword123!' }),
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
    });
  });
});
