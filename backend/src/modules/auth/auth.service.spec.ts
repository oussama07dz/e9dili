import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '../../database/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { NotificationsService } from '../notifications/notifications.service';
import { ConflictException, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

describe('AuthService Profile & Security Unit Tests', () => {
  let service: AuthService;
  let prisma: any;
  let jwtService: any;
  let notificationsService: any;

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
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

  describe('googleAuth role upgrades', () => {
    it('should upgrade existing CUSTOMER to PRO when signing in with role PRO', async () => {
      (service as any).googleClient = {
        verifyIdToken: jest.fn().mockResolvedValue({
          getPayload: () => ({
            email: 'testpro@example.com',
            name: 'Test Pro',
            sub: 'google-sub-123',
          }),
        }),
      };
      jwtService.decode = jest.fn().mockReturnValue({
        email: 'testpro@example.com',
        name: 'Test Pro',
        sub: 'google-sub-123',
      });

      prisma.user.findFirst.mockResolvedValue({
        id: 'user-uuid-existing',
        fullName: 'Test Pro',
        email: 'testpro@example.com',
        googleId: 'google-sub-123',
        role: 'CUSTOMER',
        proProfile: null,
      });

      prisma.user.update.mockResolvedValue({
        id: 'user-uuid-existing',
        fullName: 'Test Pro',
        email: 'testpro@example.com',
        googleId: 'google-sub-123',
        role: 'PRO',
        proProfile: null,
      });

      const res = await service.googleAuth({
        idToken: 'mock_google_id_token',
        role: 'PRO' as any,
      });

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-uuid-existing' },
          data: expect.objectContaining({ role: 'PRO' }),
        }),
      );
      expect(res.user.role).toBe('PRO');
    });

    it('should forbid self-registration or OAuth escalation to ADMIN role', async () => {
      await expect(
        service.register({
          fullName: 'Malicious Admin',
          email: 'evil@example.com',
          password: 'Password123!',
          role: 'ADMIN' as any,
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.googleAuth({
          idToken: 'mock_google_id_token',
          role: 'ADMIN' as any,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('changePassword', () => {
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
});
