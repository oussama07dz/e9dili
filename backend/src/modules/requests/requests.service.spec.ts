import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { RequestsService } from './requests.service';
import { PrismaService } from '../../database/prisma.service';
import { MatchingService } from '../matching/matching.service';
import { QuoteStatus, UserRole } from '@prisma/client';

describe('RequestsService RBAC, Geo & Privacy Unit Tests', () => {
  let service: RequestsService;
  let prisma: any;
  let matchingService: any;

  beforeEach(async () => {
    prisma = {
      service: { findFirst: jest.fn() },
      commune: { findUnique: jest.fn() },
      serviceRequest: {
        findUnique: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        updateMany: jest.fn(),
      },
      proProfile: { update: jest.fn() },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    matchingService = {
      findMatchingProsForRequest: jest.fn().mockResolvedValue([]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RequestsService,
        { provide: PrismaService, useValue: prisma },
        { provide: MatchingService, useValue: matchingService },
      ],
    }).compile();

    service = module.get<RequestsService>(RequestsService);
  });

  const sampleRequest = {
    id: '11111111-1111-1111-1111-111111111111',
    customerId: 'customer-owner-id',
    addressNotes: 'Rue de la Poste, Biskra',
    customer: {
      id: 'customer-owner-id',
      fullName: 'Amine Benali',
      phoneNumber: '+213661000001',
      avatarUrl: null,
    },
    service: { slug: 'reparation-climatiseur' },
    wilaya: { code: 7 },
    commune: { id: 1 },
    chatRooms: [
      { id: 'room-1', proId: 'pro-profile-1', _count: { messages: 2 } },
      { id: 'room-2', proId: 'pro-profile-2', _count: { messages: 1 } },
      { id: 'room-empty-pro3', proId: 'pro-profile-3', _count: { messages: 0 } },
    ],
    quotes: [
      {
        id: 'quote-1',
        proId: 'pro-profile-1',
        status: QuoteStatus.PENDING,
        estimatedPriceMinDzd: 2500,
        pro: {
          id: 'pro-profile-1',
          userId: 'pro-user-1',
          businessName: 'Clim Pro 1',
          user: { fullName: 'Khaled', avatarUrl: null, phoneNumber: '+213550111111' },
        },
      },
      {
        id: 'quote-2',
        proId: 'pro-profile-2',
        status: QuoteStatus.ACCEPTED,
        estimatedPriceMinDzd: 3000,
        pro: {
          id: 'pro-profile-2',
          userId: 'pro-user-2',
          businessName: 'Clim Pro 2',
          user: { fullName: 'Samir', avatarUrl: null, phoneNumber: '+213550222222' },
        },
      },
    ],
  };

  it('should reject unauthenticated or non-owner customer access to request details', async () => {
    prisma.serviceRequest.findUnique.mockResolvedValue(sampleRequest);

    await expect(
      service.getRequestById(sampleRequest.id, undefined),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.getRequestById(sampleRequest.id, {
        id: 'other-customer-id',
        role: UserRole.CUSTOMER,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.getRequestById(sampleRequest.id, {
        id: 'unrelated-pro-user',
        role: UserRole.PRO,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should allow owner customer and mask unaccepted pro phone numbers', async () => {
    prisma.serviceRequest.findUnique.mockResolvedValue(sampleRequest);

    const res: any = await service.getRequestById(sampleRequest.id, {
      id: 'customer-owner-id',
      role: UserRole.CUSTOMER,
    });

    expect(res.quotes).toHaveLength(2);
    expect(res.quotes[0].pro.user.phoneNumber).toBeNull();
    expect(res.quotes[1].pro.user.phoneNumber).toBe('+213550222222');
  });

  it('should only return the quoting pro own quote, expose their own chatRoom, and hide customer PII before acceptance', async () => {
    prisma.serviceRequest.findUnique.mockResolvedValue(sampleRequest);

    const res: any = await service.getRequestById(sampleRequest.id, {
      id: 'pro-user-1',
      role: UserRole.PRO,
    });

    expect(res.quotes).toHaveLength(1);
    expect(res.quotes[0].id).toBe('quote-1');
    expect(res.chatRooms).toEqual([{ id: 'room-1', proId: 'pro-profile-1' }]);
    expect(res.customer.fullName).toBe('Client Eqdili');
    expect(res.customer.avatarUrl).toBeNull();
    expect(res.customer.phoneNumber).toBeNull();
    expect(res.addressNotes).toBeNull();
  });

  it('should allow ADMIN to view request details', async () => {
    prisma.serviceRequest.findUnique.mockResolvedValue(sampleRequest);

    const res: any = await service.getRequestById(sampleRequest.id, {
      id: 'admin-user-id',
      role: UserRole.ADMIN,
    });

    expect(res.id).toBe(sampleRequest.id);
    expect(res.quotes).toHaveLength(2);
  });

  it('should throw NotFoundException when request does not exist', async () => {
    prisma.serviceRequest.findUnique.mockResolvedValue(null);

    await expect(
      service.getRequestById(sampleRequest.id, {
        id: 'customer-owner-id',
        role: UserRole.CUSTOMER,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('should prevent PRO accounts from submitting customer requests', async () => {
    prisma.service.findFirst.mockResolvedValue({ id: 'srv-1' });
    prisma.commune.findUnique.mockResolvedValue({ id: 1, wilayaCode: 7, latitude: 34.8, longitude: 5.7 });

    await expect(
      service.createRequest(
        {
          serviceSlug: 'reparation-climatiseur',
          wilayaCode: 7,
          communeId: 1,
          intakeResponses: {},
        } as any,
        { id: 'pro-user-1', role: UserRole.PRO },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  describe('createRequest authentication & active geography rules', () => {
    const baseDto = {
      serviceSlug: 'reparation-climatiseur',
      wilayaCode: 7,
      communeId: 1,
      intakeResponses: { issue_type: 'LEAK' },
    } as any;

    beforeEach(() => {
      prisma.service.findFirst.mockResolvedValue({
        id: 'srv-1',
        intakeSchema: {
          type: 'object',
          required: ['issue_type'],
          properties: {
            issue_type: { type: 'string', enum: ['LEAK', 'CLOG'] },
          },
        },
      });
      prisma.commune.findUnique.mockResolvedValue({
        id: 1,
        wilayaCode: 7,
        latitude: 34.8,
        longitude: 5.7,
        isActive: true,
        wilaya: { code: 7, isActive: true },
      });
    });

    it('should reject unauthenticated request creation (Option A)', async () => {
      await expect(service.createRequest(baseDto, undefined)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.serviceRequest.create).not.toHaveBeenCalled();
    });

    it('should reject requests in inactive wilayas (isActive = false)', async () => {
      prisma.commune.findUnique.mockResolvedValue({
        id: 101,
        wilayaCode: 1,
        latitude: 27.87,
        longitude: -0.28,
        isActive: true,
        wilaya: { code: 1, isActive: false },
      });

      await expect(
        service.createRequest(
          { ...baseDto, wilayaCode: 1, communeId: 101 },
          { id: 'auth-customer-1', role: UserRole.CUSTOMER },
        ),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.serviceRequest.create).not.toHaveBeenCalled();
    });

    it('should reject requests in inactive communes (isActive = false)', async () => {
      prisma.commune.findUnique.mockResolvedValue({
        id: 2,
        wilayaCode: 7,
        latitude: 34.8,
        longitude: 5.7,
        isActive: false,
        wilaya: { code: 7, isActive: true },
      });

      await expect(
        service.createRequest(
          { ...baseDto, communeId: 2 },
          { id: 'auth-customer-1', role: UserRole.CUSTOMER },
        ),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.serviceRequest.create).not.toHaveBeenCalled();
    });

    it('should allow authenticated customers to submit requests in any active wilaya/commune', async () => {
      prisma.commune.findUnique.mockResolvedValue({
        id: 505,
        wilayaCode: 16,
        latitude: 36.75,
        longitude: 3.05,
        isActive: true,
        wilaya: { code: 16, isActive: true },
      });
      prisma.serviceRequest.create.mockResolvedValue({
        id: 'req-auth-2',
        customerId: 'auth-customer-1',
        wilayaCode: 16,
        communeId: 505,
        status: 'OPEN',
      });

      const res: any = await service.createRequest(
        {
          serviceSlug: 'reparation-climatiseur',
          wilayaCode: 16,
          communeId: 505,
          intakeResponses: { issue_type: 'LEAK' },
        } as any,
        { id: 'auth-customer-1', role: UserRole.CUSTOMER },
      );

      expect(res.id).toBe('req-auth-2');
      expect(res.matchedProsCount).toBe(0);
      expect(prisma.serviceRequest.create).toHaveBeenCalled();

      const createArgs = prisma.serviceRequest.create.mock.calls[0][0];
      const ttlHours =
        (createArgs.data.expiresAt.getTime() - Date.now()) / (60 * 60 * 1000);
      expect(ttlHours).toBeGreaterThan(71.9);
      expect(ttlHours).toBeLessThanOrEqual(72.1);
    });

    it('should reject invalid intakeResponses and data-URI voice notes', async () => {
      await expect(
        service.createRequest(
          { ...baseDto, intakeResponses: { evil_unknown: 'boom' } },
          { id: 'auth-customer-1', role: UserRole.CUSTOMER },
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createRequest(
          { ...baseDto, voiceNoteUrl: 'data:audio/webm;base64,AAAA' },
          { id: 'auth-customer-1', role: UserRole.CUSTOMER },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should transition ASSIGNED request to COMPLETED and increment completedJobsCount', async () => {
      prisma.serviceRequest.findUnique.mockResolvedValue({
        id: sampleRequest.id,
        customerId: 'customer-owner-id',
        status: 'ASSIGNED',
        quotes: [{ id: 'q-1', proId: 'pro-profile-2' }],
      });
      prisma.serviceRequest.updateMany.mockResolvedValue({ count: 1 });
      prisma.proProfile.update.mockResolvedValue({});

      const res = await service.completeRequest(sampleRequest.id, {
        id: 'customer-owner-id',
        role: UserRole.CUSTOMER,
      });

      expect(res.status).toBe('COMPLETED');
      expect(prisma.proProfile.update).toHaveBeenCalledWith({
        where: { id: 'pro-profile-2' },
        data: { completedJobsCount: { increment: 1 } },
      });
    });
  });
});
