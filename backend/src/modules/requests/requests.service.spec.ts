import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { RequestsService } from './requests.service';
import { PrismaService } from '../../database/prisma.service';
import { AuthService } from '../auth/auth.service';
import { MatchingService } from '../matching/matching.service';
import { QuoteStatus, UserRole } from '@prisma/client';

describe('RequestsService RBAC & Privacy Unit Tests', () => {
  let service: RequestsService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      service: { findFirst: jest.fn() },
      commune: { findUnique: jest.fn() },
      serviceRequest: {
        findUnique: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RequestsService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuthService, useValue: { findOrCreateCustomer: jest.fn() } },
        { provide: MatchingService, useValue: { findMatchingProsForRequest: jest.fn() } },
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
    chatRooms: [{ id: 'room-1', proId: 'pro-profile-1' }],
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

  it('should only return the quoting pro own quote and keep customer phone hidden until accepted', async () => {
    prisma.serviceRequest.findUnique.mockResolvedValue(sampleRequest);

    const res: any = await service.getRequestById(sampleRequest.id, {
      id: 'pro-user-1',
      role: UserRole.PRO,
    });

    expect(res.quotes).toHaveLength(1);
    expect(res.quotes[0].id).toBe('quote-1');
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
});
