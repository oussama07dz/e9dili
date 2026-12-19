import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { QuoteStatus, RequestStatus } from '@prisma/client';

function formatReviewerInitials(fullName?: string | null): string {
  if (!fullName || !fullName.trim()) return 'Client Eqdili';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return parts.map((p) => `${p[0].toUpperCase()}.`).join(' ');
}

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async createReview(customerId: string, dto: CreateReviewDto) {
    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: dto.requestId },
      include: {
        quotes: {
          where: { status: QuoteStatus.ACCEPTED },
        },
        review: true,
      },
    });

    if (!request) {
      throw new NotFoundException('Service request not found');
    }

    if (request.customerId !== customerId) {
      throw new ForbiddenException('Only the customer who created this request can leave a review');
    }

    if (request.status !== RequestStatus.COMPLETED) {
      throw new BadRequestException(
        'A verified review can only be submitted after the job is marked COMPLETED',
      );
    }

    if (request.review) {
      throw new BadRequestException('A review has already been submitted for this service request');
    }

    const acceptedQuote = request.quotes[0];
    if (!acceptedQuote) {
      throw new BadRequestException('No accepted quote found for this service request');
    }

    const proId = acceptedQuote.proId;

    // Create review and recalculate ProProfile aggregates inside a single transaction.
    // completedJobsCount is incremented when the request transitions to COMPLETED.
    try {
      return await this.prisma.$transaction(async (tx) => {
        const review = await tx.review.create({
          data: {
            requestId: request.id,
            customerId,
            proId,
            rating: dto.rating,
            comment: dto.comment?.trim() || null,
          },
        });

        const aggregates = await tx.review.aggregate({
          where: { proId },
          _avg: { rating: true },
          _count: { rating: true },
        });

        await tx.proProfile.update({
          where: { id: proId },
          data: {
            ratingAvg: aggregates._avg.rating ?? 0,
            reviewsCount: aggregates._count.rating ?? 0,
          },
        });

        return review;
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new BadRequestException('A review has already been submitted for this service request');
      }
      throw err;
    }
  }

  async getReviewsForPro(proId: string) {
    const reviews = await this.prisma.review.findMany({
      where: { proId },
      include: {
        customer: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Privacy: mask reviewer full names in public listings
    return reviews.map((r) => ({
      ...r,
      customer: {
        id: r.customer.id,
        fullName: formatReviewerInitials(r.customer.fullName),
        avatarUrl: r.customer.avatarUrl,
      },
    }));
  }
}
