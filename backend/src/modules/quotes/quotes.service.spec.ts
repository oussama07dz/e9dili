import { Test, TestingModule } from '@nestjs/testing';
import { QuotesService } from './quotes.service';
import { PrismaService } from '../../database/prisma.service';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { KycStatus, QuoteStatus, RequestStatus } from '@prisma/client';

describe('QuotesService Unit Tests (Fair Play Cap & Double-Spend Prevention)', () => {
  let service: QuotesService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      proProfile: {
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      serviceRequest: {
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      quote: {
        findUnique: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
      chatRoom: {
        upsert: jest.fn().mockResolvedValue({ id: 'room-1' }),
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      chatMessage: {
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'msg-1' }),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      walletTransaction: {
        create: jest.fn(),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'req-uuid-1' }]),
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuotesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<QuotesService>(QuotesService);
  });

  it('should enforce fair play quote cap (max 4 quotes per request)', async () => {
    prisma.proProfile.findUnique.mockResolvedValue({
      id: 'pro-uuid-1',
      kycStatus: KycStatus.APPROVED,
      walletBalanceCredits: 100,
    });

    prisma.serviceRequest.findUnique.mockResolvedValue({
      id: 'req-uuid-1',
      status: RequestStatus.OPEN,
      expiresAt: new Date(Date.now() + 1000000),
      quotesReceivedCount: 4,
      maxQuotesAllowed: 4,
      service: { baseLeadCredits: 10 },
    });

    await expect(
      service.submitQuote('user-pro-1', {
        requestId: 'req-uuid-1',
        estimatedPriceMinDzd: 2500,
        message: 'Devis intervention',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('should prevent duplicate quote bids by the same artisan on the same request', async () => {
    prisma.proProfile.findUnique.mockResolvedValue({
      id: 'pro-uuid-1',
      kycStatus: KycStatus.APPROVED,
      walletBalanceCredits: 100,
    });

    prisma.serviceRequest.findUnique.mockResolvedValue({
      id: 'req-uuid-1',
      status: RequestStatus.OPEN,
      expiresAt: new Date(Date.now() + 1000000),
      quotesReceivedCount: 1,
      maxQuotesAllowed: 4,
      service: { baseLeadCredits: 10 },
    });

    prisma.quote.findUnique.mockResolvedValue({
      id: 'existing-quote-id',
    });

    await expect(
      service.submitQuote('user-pro-1', {
        requestId: 'req-uuid-1',
        estimatedPriceMinDzd: 2500,
        message: 'Second devis',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('should prevent double-spend and reject quote if wallet credits are insufficient', async () => {
    prisma.proProfile.findUnique.mockResolvedValue({
      id: 'pro-uuid-1',
      kycStatus: KycStatus.APPROVED,
      walletBalanceCredits: 5, // Only 5 credits available
    });

    prisma.serviceRequest.findUnique.mockResolvedValue({
      id: 'req-uuid-1',
      status: RequestStatus.OPEN,
      expiresAt: new Date(Date.now() + 1000000),
      quotesReceivedCount: 1,
      maxQuotesAllowed: 4,
      service: { baseLeadCredits: 10 }, // 10 credits required
    });

    prisma.quote.findUnique.mockResolvedValue(null);

    await expect(
      service.submitQuote('user-pro-1', {
        requestId: 'req-uuid-1',
        estimatedPriceMinDzd: 2500,
        message: 'Devis intervention',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('should atomically prevent double-spend inside $transaction if concurrent update decrements balance first', async () => {
    prisma.proProfile.findUnique.mockResolvedValue({
      id: 'pro-uuid-1',
      kycStatus: KycStatus.APPROVED,
      walletBalanceCredits: 10,
    });

    prisma.serviceRequest.findUnique.mockResolvedValue({
      id: 'req-uuid-1',
      status: RequestStatus.OPEN,
      expiresAt: new Date(Date.now() + 1000000),
      quotesReceivedCount: 1,
      maxQuotesAllowed: 4,
      service: { baseLeadCredits: 10 },
    });

    prisma.quote.findUnique.mockResolvedValue(null);
    prisma.proProfile.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.submitQuote('user-pro-1', {
        requestId: 'req-uuid-1',
        estimatedPriceMinDzd: 2500,
        message: 'Concurrent devis',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.quote.create).not.toHaveBeenCalled();
  });

  it('should reject acceptQuote for non-PENDING quotes or CANCELLED/COMPLETED requests', async () => {
    prisma.quote.findUnique.mockResolvedValue({
      id: 'q-1',
      requestId: 'req-1',
      proId: 'pro-1',
      status: QuoteStatus.WITHDRAWN,
      request: { customerId: 'cust-1', status: RequestStatus.OPEN, customer: {}, },
      pro: { user: {} },
    });

    await expect(service.acceptQuote('q-1', 'cust-1')).rejects.toThrow(BadRequestException);

    prisma.quote.findUnique.mockResolvedValue({
      id: 'q-1',
      requestId: 'req-1',
      proId: 'pro-1',
      status: QuoteStatus.PENDING,
      request: { customerId: 'cust-1', status: RequestStatus.CANCELLED, customer: {} },
      pro: { user: {} },
    });

    await expect(service.acceptQuote('q-1', 'cust-1')).rejects.toThrow(BadRequestException);
  });

  it('should fail acceptQuote with ConflictException on concurrent double-accept race', async () => {
    prisma.quote.findUnique.mockResolvedValue({
      id: 'q-1',
      requestId: 'req-1',
      proId: 'pro-1',
      status: QuoteStatus.PENDING,
      request: { customerId: 'cust-1', status: RequestStatus.OPEN, customer: {} },
      pro: { user: {} },
    });
    prisma.quote.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.acceptQuote('q-1', 'cust-1')).rejects.toThrow(ConflictException);
    expect(prisma.serviceRequest.updateMany).not.toHaveBeenCalled();
  });

  it('should upsert ChatRoom and seed the artisan first message inside submitQuote transaction', async () => {
    prisma.proProfile.findUnique.mockResolvedValue({
      id: 'pro-uuid-1',
      kycStatus: KycStatus.APPROVED,
      walletBalanceCredits: 50,
    });
    prisma.serviceRequest.findUnique.mockResolvedValue({
      id: 'req-uuid-1',
      customerId: 'cust-1',
      status: RequestStatus.OPEN,
      expiresAt: new Date(Date.now() + 1000000),
      quotesReceivedCount: 0,
      maxQuotesAllowed: 4,
      service: { baseLeadCredits: 10 },
    });
    prisma.quote.findUnique.mockResolvedValue(null);
    prisma.proProfile.updateMany.mockResolvedValue({ count: 1 });
    prisma.quote.create.mockResolvedValue({ id: 'quote-new-1' });
    prisma.serviceRequest.updateMany.mockResolvedValue({ count: 1 });
    prisma.chatRoom.upsert.mockResolvedValue({ id: 'room-new-1' });
    prisma.chatMessage.count.mockResolvedValue(0);

    const res = await service.submitQuote('user-pro-1', {
      requestId: 'req-uuid-1',
      estimatedPriceMinDzd: 2500,
      message: 'Je suis disponible maintenant',
    });

    expect(res.chatRoomId).toBe('room-new-1');
    expect(prisma.chatRoom.upsert).toHaveBeenCalled();
    expect(prisma.chatMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          roomId: 'room-new-1',
          senderId: 'user-pro-1',
          content: 'Je suis disponible maintenant',
        }),
      }),
    );
  });

  it('should allow owning customer to decline a PENDING quote without cancelling the request', async () => {
    prisma.quote.findUnique.mockResolvedValue({
      id: 'q-decline-1',
      requestId: 'req-1',
      proId: 'pro-1',
      status: QuoteStatus.PENDING,
      request: { id: 'req-1', customerId: 'cust-1', status: RequestStatus.OPEN },
      pro: { id: 'pro-1', userId: 'pro-user-1' },
    });
    prisma.quote.updateMany.mockResolvedValue({ count: 1 });
    prisma.chatRoom.findUnique.mockResolvedValue({ id: 'room-1' });

    const res = await service.declineQuote('q-decline-1', 'cust-1');
    expect(res.success).toBe(true);
    expect(res.status).toBe(QuoteStatus.DECLINED);
    expect(prisma.serviceRequest.updateMany).not.toHaveBeenCalled();
  });
});
