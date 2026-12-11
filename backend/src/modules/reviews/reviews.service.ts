import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { QuoteStatus, RequestStatus } from '@prisma/client';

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

    if (request.status !== RequestStatus.ASSIGNED && request.status !== RequestStatus.COMPLETED) {
      throw new BadRequestException('A review can only be submitted once an artisan quote has been accepted');
    }

    if (request.review) {
      throw new BadRequestException('A review has already been submitted for this service request');
    }

    const acceptedQuote = request.quotes[0];
    if (!acceptedQuote) {
      throw new BadRequestException('No accepted quote found for this service request');
    }

    const proId = acceptedQuote.proId;

    // Create review and update request status to COMPLETED if not already
    const [review] = await this.prisma.$transaction([
      this.prisma.review.create({
        data: {
          requestId: request.id,
          customerId,
          proId,
          rating: dto.rating,
          comment: dto.comment,
        },
      }),
      this.prisma.serviceRequest.update({
        where: { id: request.id },
        data: { status: RequestStatus.COMPLETED },
      }),
    ]);

    // Recalculate ProProfile ratingAvg and reviewsCount
    const aggregates = await this.prisma.review.aggregate({
      where: { proId },
      _avg: { rating: true },
      _count: { rating: true },
    });

    await this.prisma.proProfile.update({
      where: { id: proId },
      data: {
        ratingAvg: aggregates._avg.rating || 5.0,
        reviewsCount: aggregates._count.rating || 1,
        completedJobsCount: { increment: 1 },
      },
    });

    return review;
  }

  async getReviewsForPro(proId: string) {
    return this.prisma.review.findMany({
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
  }
}
