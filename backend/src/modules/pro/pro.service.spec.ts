import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ProService } from './pro.service';
import { PrismaService } from '../../database/prisma.service';
import { MatchingService } from '../matching/matching.service';
import { KycStatus, PaymentGateway, TransactionType, UserRole } from '@prisma/client';
import { computePasswordVersion } from '../../common/utils/env.util';

describe('ProService Unit Tests', () => {
  let service: ProService;
  let prisma: any;
  let matchingService: any;
  let jwtService: any;

  beforeEach(async () => {
    prisma = {
      commune: { findUnique: jest.fn(), findMany: jest.fn() },
      service: { findMany: jest.fn() },
      user: { findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
      serviceRequest: { count: jest.fn() },
      proProfile: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
      walletTransaction: { create: jest.fn() },
      proService: { deleteMany: jest.fn(), createMany: jest.fn() },
      proCommuneCoverage: { deleteMany: jest.fn(), createMany: jest.fn() },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    matchingService = {
      getLeadsForPro: jest.fn().mockResolvedValue([{ id: 'lead-1' }]),
    };

    jwtService = { sign: jest.fn().mockReturnValue('pro-jwt') };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProService,
        { provide: PrismaService, useValue: prisma },
        { provide: MatchingService, useValue: matchingService },
        { provide: JwtService, useValue: jwtService },
      ],
    }).compile();

    service = module.get<ProService>(ProService);
  });

  it('should return empty leads array when pro KYC is not APPROVED', async () => {
    prisma.proProfile.findUnique.mockResolvedValue({
      id: 'pro-1',
      kycStatus: KycStatus.UNSUBMITTED,
    });

    const leads = await service.getLeads('user-1');
    expect(leads).toEqual([]);
    expect(matchingService.getLeadsForPro).not.toHaveBeenCalled();
  });

  it('should reject inactive wilaya or commune in createOrUpdateProfile', async () => {
    prisma.commune.findUnique.mockResolvedValue({
      id: 101,
      wilayaCode: 1,
      isActive: true,
      wilaya: { code: 1, isActive: false },
    });

    await expect(
      service.createOrUpdateProfile('user-1', {
        businessName: 'Test Pro',
        wilayaCode: 1,
        communeId: 101,
        serviceSlugs: ['plomberie-generale'],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('should prevent customers with existing service requests from converting into PRO', async () => {
    prisma.commune.findUnique.mockResolvedValue({
      id: 1,
      wilayaCode: 7,
      latitude: 34.85,
      longitude: 5.72,
      isActive: true,
      wilaya: { code: 7, isActive: true },
    });
    prisma.service.findMany.mockResolvedValue([{ id: 'srv-1' }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'cust-1',
      email: 'cust@example.com',
      role: UserRole.CUSTOMER,
    });
    prisma.serviceRequest.count.mockResolvedValue(1);

    await expect(
      service.createOrUpdateProfile('cust-1', {
        businessName: 'Converted Pro',
        wilayaCode: 7,
        communeId: 1,
        serviceSlugs: ['plomberie-generale'],
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should atomically create ProProfile + PROMO_BONUS WalletTransaction and clear coverage when [] is passed', async () => {
    prisma.commune.findUnique.mockResolvedValue({
      id: 1,
      wilayaCode: 7,
      latitude: 34.85,
      longitude: 5.72,
      isActive: true,
      wilaya: { code: 7, isActive: true },
    });
    prisma.service.findMany.mockResolvedValue([{ id: 'srv-1' }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-pro-1',
      email: 'pro@example.com',
      role: UserRole.PRO,
    });
    prisma.proProfile.findUnique
      .mockResolvedValueOnce(null) // inside transaction check
      .mockResolvedValueOnce({ id: 'pro-1', walletBalanceCredits: 100 }); // getProfile after tx
    prisma.proProfile.create.mockResolvedValue({ id: 'pro-1', walletBalanceCredits: 100 });

    await service.createOrUpdateProfile('user-pro-1', {
      businessName: 'Karim Plomberie',
      wilayaCode: 7,
      communeId: 1,
      serviceSlugs: ['plomberie-generale'],
      coverageCommuneIds: [],
    });

    expect(prisma.walletTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        proId: 'pro-1',
        type: TransactionType.WALLET_RECHARGE,
        creditsDelta: 100,
        paymentGateway: PaymentGateway.PROMO_BONUS,
        status: 'COMPLETED',
      }),
    });
    expect(prisma.proCommuneCoverage.deleteMany).toHaveBeenCalledWith({
      where: { proId: 'pro-1' },
    });
    expect(prisma.proCommuneCoverage.createMany).not.toHaveBeenCalled();
  });

  it('should reset kycStatus to PENDING when an APPROVED pro changes identity fields', async () => {
    prisma.commune.findUnique.mockResolvedValue({
      id: 1,
      wilayaCode: 7,
      latitude: 34.85,
      longitude: 5.72,
      isActive: true,
      wilaya: { code: 7, isActive: true },
    });
    prisma.service.findMany.mockResolvedValue([{ id: 'srv-1' }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-pro-1',
      email: 'pro@example.com',
      phoneNumber: '+213661000000',
      role: UserRole.PRO,
    });
    prisma.proProfile.findUnique
      .mockResolvedValueOnce({
        id: 'pro-1',
        kycStatus: KycStatus.APPROVED,
        businessName: 'Old Name',
        wilayaCode: 7,
        communeId: 1,
      })
      .mockResolvedValueOnce({ id: 'pro-1', kycStatus: KycStatus.PENDING });
    prisma.proProfile.update.mockResolvedValue({ id: 'pro-1', kycStatus: KycStatus.PENDING });

    await service.createOrUpdateProfile('user-pro-1', {
      businessName: 'New Name',
      wilayaCode: 7,
      communeId: 1,
      serviceSlugs: ['plomberie-generale'],
    });

    expect(prisma.proProfile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ kycStatus: KycStatus.PENDING }),
      }),
    );
  });

  it('should include pver claim when signing JWT after Customer-to-Pro upgrade', async () => {
    prisma.commune.findUnique.mockResolvedValue({
      id: 1,
      wilayaCode: 7,
      latitude: 34.85,
      longitude: 5.72,
      isActive: true,
      wilaya: { code: 7, isActive: true },
    });
    prisma.service.findMany.mockResolvedValue([{ id: 'srv-1' }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'cust-upgrade-1',
      email: 'upgrade@example.com',
      phoneNumber: '+213661234567',
      role: UserRole.CUSTOMER,
      passwordHash: '$2b$10$examplehashvalue',
    });
    prisma.serviceRequest.count.mockResolvedValue(0);
    prisma.proProfile.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'pro-new-1', walletBalanceCredits: 100 });
    prisma.proProfile.create.mockResolvedValue({ id: 'pro-new-1', walletBalanceCredits: 100 });

    const res: any = await service.createOrUpdateProfile('cust-upgrade-1', {
      businessName: 'Upgraded Pro',
      wilayaCode: 7,
      communeId: 1,
      serviceSlugs: ['plomberie-generale'],
    });

    expect(jwtService.sign).toHaveBeenCalledWith({
      sub: 'cust-upgrade-1',
      email: 'upgrade@example.com',
      role: UserRole.PRO,
      pver: computePasswordVersion('$2b$10$examplehashvalue'),
    });
    expect(res.accessToken).toBe('pro-jwt');
  });
});
