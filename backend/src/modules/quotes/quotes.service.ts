import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateQuoteDto } from './dto/create-quote.dto';
import {
  RequestStatus,
  QuoteStatus,
  TransactionType,
  KycStatus,
} from '@prisma/client';

@Injectable()
export class QuotesService {
  constructor(private prisma: PrismaService) {}

  /**
   * Pro submits a quotation for a service request.
   * Enforces:
   * 1. Approved KYC status.
   * 2. Quote limit cap (max 4 quotes per request).
   * 3. Atomic wallet credit deduction + ledger audit record in a single transaction.
   * 4. Double-spend prevention.
   */
  async submitQuote(proUserId: string, dto: CreateQuoteDto) {
    // 1. Verify Pro Profile
    const pro = await this.prisma.proProfile.findUnique({
      where: { userId: proUserId },
      include: { user: true },
    });

    if (!pro) {
      throw new ForbiddenException('Only registered artisans can submit quotes');
    }

    if (pro.kycStatus !== KycStatus.APPROVED) {
      throw new ForbiddenException(
        'Votre compte artisan doit être vérifié (KYC approuvé) pour envoyer des devis',
      );
    }

    // 2. Verify Request & Expiration
    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: dto.requestId },
      include: {
        service: true,
      },
    });

    if (!request) {
      throw new NotFoundException('Service request not found');
    }

    if (request.status !== RequestStatus.OPEN && request.status !== RequestStatus.QUOTED) {
      throw new BadRequestException('This service request is no longer accepting quotes');
    }

    if (request.expiresAt < new Date()) {
      throw new BadRequestException('This service request has expired');
    }

    // 3. Enforce Quote Limit Cap (Invariant: Max 3-4 quotes per request)
    if (request.quotesReceivedCount >= request.maxQuotesAllowed) {
      throw new BadRequestException(
        `Ce projet a atteint le plafond maximum de ${request.maxQuotesAllowed} devis pour protéger la conversion des artisans`,
      );
    }

    // 4. Prevent Duplicate Quotes by same Pro
    const existingQuote = await this.prisma.quote.findUnique({
      where: {
        requestId_proId: {
          requestId: dto.requestId,
          proId: pro.id,
        },
      },
    });

    if (existingQuote) {
      throw new ConflictException('You have already submitted a quote for this request');
    }

    // 5. Determine Lead Cost & Double-Spend Check
    const leadCostCredits = request.service.baseLeadCredits || 10;

    if (pro.walletBalanceCredits < leadCostCredits) {
      throw new BadRequestException(
        `Solde de crédits insuffisant (${pro.walletBalanceCredits} crédits disponibles, ${leadCostCredits} requis). Veuillez recharger votre portefeuille.`,
      );
    }

    // 6. ATOMIC TRANSACTION: Balance deduction + Ledger creation + Quote creation + Counter increment
    const result = await this.prisma.$transaction(async (tx) => {
      // 6a. Atomic balance decrement
      const updatedPro = await tx.proProfile.update({
        where: { id: pro.id },
        data: {
          walletBalanceCredits: { decrement: leadCostCredits },
        },
      });

      // 6b. Ledger audit record
      await tx.walletTransaction.create({
        data: {
          proId: pro.id,
          type: TransactionType.LEAD_FEE,
          creditsDelta: -leadCostCredits,
          amountDzd: 0,
          status: 'COMPLETED',
        },
      });

      // 6c. Create Quote record
      const quote = await tx.quote.create({
        data: {
          requestId: dto.requestId,
          proId: pro.id,
          estimatedPriceMinDzd: dto.estimatedPriceMinDzd,
          estimatedPriceMaxDzd: dto.estimatedPriceMaxDzd || null,
          message: dto.message.trim(),
          devisPdfUrl: dto.devisPdfUrl || null,
          leadCreditsPaid: leadCostCredits,
          status: QuoteStatus.PENDING,
        },
        include: {
          pro: {
            select: {
              id: true,
              businessName: true,
              ratingAvg: true,
              reviewsCount: true,
              completedJobsCount: true,
              user: {
                select: {
                  fullName: true,
                  avatarUrl: true,
                },
              },
            },
          },
        },
      });

      // 6d. Increment quotesReceivedCount and auto-update status to QUOTED if cap reached
      const newCount = request.quotesReceivedCount + 1;
      const newStatus =
        newCount >= request.maxQuotesAllowed ? RequestStatus.QUOTED : request.status;

      await tx.serviceRequest.update({
        where: { id: dto.requestId },
        data: {
          quotesReceivedCount: { increment: 1 },
          status: newStatus,
        },
      });

      return {
        quote,
        remainingCredits: updatedPro.walletBalanceCredits,
      };
    });

    return result;
  }

  /**
   * Get quotes for a request.
   * If customer: views all received quotes.
   * If pro: views only their own quote.
   */
  async getQuotesForRequest(requestId: string, userId: string) {
    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: requestId },
      select: { customerId: true },
    });

    if (!request) {
      throw new NotFoundException('Service request not found');
    }

    const isCustomer = request.customerId === userId;

    if (isCustomer) {
      return this.prisma.quote.findMany({
        where: { requestId },
        include: {
          pro: {
            select: {
              id: true,
              businessName: true,
              ratingAvg: true,
              reviewsCount: true,
              completedJobsCount: true,
              user: {
                select: {
                  fullName: true,
                  avatarUrl: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    // If pro, only return their own quote
    const pro = await this.prisma.proProfile.findUnique({
      where: { userId },
    });

    if (!pro) {
      throw new ForbiddenException('Not authorized to view quotes for this request');
    }

    return this.prisma.quote.findMany({
      where: { requestId, proId: pro.id },
    });
  }

  /**
   * Customer accepts an artisan quote.
   * Invariant: Reveals full customer phone number & creates ChatRoom for direct communication!
   */
  async acceptQuote(quoteId: string, customerUserId: string) {
    const quote = await this.prisma.quote.findUnique({
      where: { id: quoteId },
      include: {
        request: {
          include: {
            customer: true,
          },
        },
        pro: {
          include: {
            user: true,
          },
        },
      },
    });

    if (!quote) {
      throw new NotFoundException('Quote not found');
    }

    if (quote.request.customerId !== customerUserId) {
      throw new ForbiddenException('Only the customer who created the request can accept a quote');
    }

    if (quote.status === QuoteStatus.ACCEPTED) {
      throw new BadRequestException('This quote has already been accepted');
    }

    // Atomic acceptance transaction
    await this.prisma.$transaction(async (tx) => {
      // 1. Accept this quote
      await tx.quote.update({
        where: { id: quoteId },
        data: { status: QuoteStatus.ACCEPTED },
      });

      // 2. Decline all other quotes for this request
      await tx.quote.updateMany({
        where: {
          requestId: quote.requestId,
          id: { not: quoteId },
        },
        data: { status: QuoteStatus.DECLINED },
      });

      // 3. Mark request as ASSIGNED
      await tx.serviceRequest.update({
        where: { id: quote.requestId },
        data: { status: RequestStatus.ASSIGNED },
      });

      // 4. Initialize Chat Room between Customer and Pro
      await tx.chatRoom.upsert({
        where: {
          requestId_proId: {
            requestId: quote.requestId,
            proId: quote.proId,
          },
        },
        update: {},
        create: {
          requestId: quote.requestId,
          proId: quote.proId,
        },
      });
    });

    // Return mutual contact connection
    return {
      success: true,
      message: 'Quote accepted! Direct phone contact is now unlocked and chat room is active.',
      quoteId: quote.id,
      requestStatus: RequestStatus.ASSIGNED,
      customer: {
        id: quote.request.customer.id,
        fullName: quote.request.customer.fullName,
        phoneNumber: quote.request.customer.phoneNumber, // Revealed upon acceptance!
      },
      pro: {
        id: quote.pro.id,
        businessName: quote.pro.businessName,
        artisanName: quote.pro.user.fullName,
        phoneNumber: quote.pro.user.phoneNumber,
      },
    };
  }
}
