import { Test, TestingModule } from '@nestjs/testing';
import { ReviewsService } from './reviews.service';
import { PrismaService } from '../../database/prisma.service';
import { BadRequestException } from '@nestjs/common';
import { QuoteStatus, RequestStatus } from '@prisma/client';

describe('ReviewsService Verified Review Invariants', () => {
  let service: ReviewsService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      serviceRequest: { findUnique: jest.fn() },
      review: {
        create: jest.fn(),
        aggregate: jest.fn(),
        findMany: jest.fn(),
      },
      proProfile: { update: jest.fn() },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<ReviewsService>(ReviewsService);
  });

  it('should reject review submission when request is only ASSIGNED (not COMPLETED)', async () => {
    prisma.serviceRequest.findUnique.mockResolvedValue({
      id: 'req-1',
      customerId: 'cust-1',
      status: RequestStatus.ASSIGNED,
      review: null,
      quotes: [{ id: 'q-1', proId: 'pro-1', status: QuoteStatus.ACCEPTED }],
    });

    await expect(
      service.createReview('cust-1', { requestId: 'req-1', rating: 5, comment: 'Too early' }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.review.create).not.toHaveBeenCalled();
  });

  it('should compute rating aggregates inside $transaction without fake 5.0/1 fallbacks', async () => {
    prisma.serviceRequest.findUnique.mockResolvedValue({
      id: 'req-1',
      customerId: 'cust-1',
      status: RequestStatus.COMPLETED,
      review: null,
      quotes: [{ id: 'q-1', proId: 'pro-1', status: QuoteStatus.ACCEPTED }],
    });
    prisma.review.create.mockResolvedValue({ id: 'rev-1', rating: 3 });
    prisma.review.aggregate.mockResolvedValue({ _avg: { rating: 3.5 }, _count: { rating: 2 } });
    prisma.proProfile.update.mockResolvedValue({});

    const res = await service.createReview('cust-1', {
      requestId: 'req-1',
      rating: 3,
      comment: 'Bon travail',
    });

    expect(res.id).toBe('rev-1');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.proProfile.update).toHaveBeenCalledWith({
      where: { id: 'pro-1' },
      data: {
        ratingAvg: 3.5,
        reviewsCount: 2,
      },
    });
  });

  it('should mask reviewer full names to initials in public listings', async () => {
    prisma.review.findMany.mockResolvedValue([
      {
        id: 'rev-1',
        rating: 5,
        comment: 'Top',
        customer: { id: 'cust-1', fullName: 'Amine Benali', avatarUrl: null },
      },
    ]);

    const res = await service.getReviewsForPro('pro-1');
    expect(res[0].customer.fullName).toBe('A. B.');
  });
});
