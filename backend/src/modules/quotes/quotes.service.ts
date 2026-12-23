import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateQuoteDto } from './dto/create-quote.dto';
import { assertDocumentOwnedBy } from '../uploads/uploads.service';
import { ChatGateway } from '../chat/chat.gateway';
import {
  RequestStatus,
  QuoteStatus,
  TransactionType,
  KycStatus,
} from '@prisma/client';

@Injectable()
export class QuotesService {
  constructor(
    private prisma: PrismaService,
    @Optional() private chatGateway?: ChatGateway,
  ) {}

  /**
   * Pro submits a quotation for a service request.
   * Enforces:
   * 1. Approved KYC status.
   * 2. Quote limit cap (max 4 quotes per request).
   * 3. Atomic wallet credit deduction + ledger audit record in a single transaction.
   * 4. Double-spend prevention.
   */
  async submitQuote(proUserId: string, dto: CreateQuoteDto) {
    if (
      dto.estimatedPriceMaxDzd !== undefined &&
      dto.estimatedPriceMaxDzd !== null &&
      dto.estimatedPriceMaxDzd < dto.estimatedPriceMinDzd
    ) {
      throw new BadRequestException(
        'estimatedPriceMaxDzd must be greater than or equal to estimatedPriceMinDzd',
      );
    }

    const devisPdfUrl = dto.devisPdfUrl
      ? assertDocumentOwnedBy(dto.devisPdfUrl, proUserId, 'devisPdfUrl')
      : null;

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

    // 6. ATOMIC TRANSACTION: Row-locked cap + conditional balance deduction + Ledger + Quote + Counter
    const result = await this.prisma.$transaction(async (tx) => {
      if (typeof tx.$queryRaw === 'function') {
        await tx.$queryRaw`SELECT id FROM service_requests WHERE id = ${dto.requestId}::uuid FOR UPDATE`;
      }

      const lockedRequest = await tx.serviceRequest.findUnique({
        where: { id: dto.requestId },
        select: {
          status: true,
          expiresAt: true,
          quotesReceivedCount: true,
          maxQuotesAllowed: true,
        },
      });

      if (!lockedRequest) {
        throw new NotFoundException('Service request not found');
      }
      if (
        lockedRequest.status !== RequestStatus.OPEN &&
        lockedRequest.status !== RequestStatus.QUOTED
      ) {
        throw new BadRequestException('This service request is no longer accepting quotes');
      }
      if (lockedRequest.expiresAt < new Date()) {
        throw new BadRequestException('This service request has expired');
      }
      if (lockedRequest.quotesReceivedCount >= lockedRequest.maxQuotesAllowed) {
        throw new BadRequestException(
          `Ce projet a atteint le plafond maximum de ${lockedRequest.maxQuotesAllowed} devis pour protéger la conversion des artisans`,
        );
      }

      // 6a. Conditional atomic balance decrement (prevents concurrent double-spend)
      const debited = await tx.proProfile.updateMany({
        where: {
          id: pro.id,
          walletBalanceCredits: { gte: leadCostCredits },
        },
        data: {
          walletBalanceCredits: { decrement: leadCostCredits },
        },
      });

      if (debited.count !== 1) {
        throw new BadRequestException(
          `Solde de crédits insuffisant (${leadCostCredits} crédits requis). Veuillez recharger votre portefeuille.`,
        );
      }

      const updatedPro = await tx.proProfile.findUnique({
        where: { id: pro.id },
        select: { walletBalanceCredits: true },
      });

      // 6b. Ledger audit record
      await tx.walletTransaction.create({
        data: {
          proId: pro.id,
          type: TransactionType.LEAD_FEE,
          creditsDelta: -leadCostCredits,
          amountDzd: 0,
          notes: `Devis pour demande ${dto.requestId.slice(0, 8)}`,
          status: 'COMPLETED',
        },
      });

      // 6c. Create Quote record (unique constraint [requestId, proId] guards duplicates)
      let quote: any;
      try {
        quote = await tx.quote.create({
          data: {
            requestId: dto.requestId,
            proId: pro.id,
            estimatedPriceMinDzd: dto.estimatedPriceMinDzd,
            estimatedPriceMaxDzd: dto.estimatedPriceMaxDzd || null,
            message: dto.message.trim(),
            devisPdfUrl,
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
      } catch (err: any) {
        if (err?.code === 'P2002') {
          throw new ConflictException('You have already submitted a quote for this request');
        }
        throw err;
      }

      // 6d. Increment quotesReceivedCount atomically and auto-update status to QUOTED if cap reached
      const newCount = lockedRequest.quotesReceivedCount + 1;
      const newStatus =
        newCount >= lockedRequest.maxQuotesAllowed ? RequestStatus.QUOTED : lockedRequest.status;

      const incremented = await tx.serviceRequest.updateMany({
        where: {
          id: dto.requestId,
          quotesReceivedCount: { lt: lockedRequest.maxQuotesAllowed },
        },
        data: {
          quotesReceivedCount: { increment: 1 },
          status: newStatus,
        },
      });

      if (incremented.count !== 1) {
        throw new BadRequestException(
          `Ce projet a atteint le plafond maximum de ${lockedRequest.maxQuotesAllowed} devis pour protéger la conversion des artisans`,
        );
      }

      // 6e. Ensure a ChatRoom exists for (requestId, proId) and seed the 1st message
      // if the artisan used the quick-quote form without chatting first.
      let chatRoomId: string | null = null;
      let seededMessageId: string | null = null;
      if (typeof tx.chatRoom?.upsert === 'function') {
        const room = await tx.chatRoom.upsert({
          where: {
            requestId_proId: {
              requestId: dto.requestId,
              proId: pro.id,
            },
          },
          update: {},
          create: {
            requestId: dto.requestId,
            proId: pro.id,
          },
        });
        chatRoomId = room?.id ?? null;

        if (
          chatRoomId &&
          typeof tx.chatMessage?.count === 'function' &&
          typeof tx.chatMessage?.create === 'function'
        ) {
          const existingCount = await tx.chatMessage.count({
            where: { roomId: chatRoomId },
          });
          if (existingCount === 0) {
            const seeded = await tx.chatMessage.create({
              data: {
                roomId: chatRoomId,
                senderId: proUserId,
                content: dto.message.trim(),
                isRead: false,
              },
            });
            seededMessageId = seeded?.id ?? null;
          }
        }
      }

      return {
        quote,
        remainingCredits: updatedPro?.walletBalanceCredits ?? pro.walletBalanceCredits - leadCostCredits,
        chatRoomId,
        seededMessageId,
      };
    });

    if (result.chatRoomId && this.chatGateway) {
      await this.chatGateway.notifyRoomStateChange(result.chatRoomId).catch(() => {});
    }

    return {
      quote: result.quote,
      remainingCredits: result.remainingCredits,
      chatRoomId: result.chatRoomId,
    };
  }

  /**
   * Get all quotes submitted by the authenticated artisan along with chatRoomId
   * and unread message counts. Never exposes customer PII before acceptance.
   */
  async getMyQuotes(proUserId: string) {
    const pro = await this.prisma.proProfile.findUnique({
      where: { userId: proUserId },
      select: { id: true },
    });

    if (!pro) {
      throw new ForbiddenException('Only registered artisans can view their submitted quotes');
    }

    const quotes = await this.prisma.quote.findMany({
      where: { proId: pro.id },
      include: {
        request: {
          select: {
            id: true,
            urgency: true,
            status: true,
            createdAt: true,
            expiresAt: true,
            service: { select: { id: true, slug: true, nameFr: true, nameAr: true } },
            wilaya: { select: { code: true, nameFr: true, nameAr: true } },
            commune: { select: { id: true, nameFr: true, nameAr: true } },
            chatRooms: {
              where: { proId: pro.id },
              select: {
                id: true,
                _count: { select: { messages: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const roomIds = quotes
      .map((q) => q.request.chatRooms[0]?.id)
      .filter((id): id is string => Boolean(id));

    const unreadMap = new Map<string, number>();
    if (roomIds.length > 0 && typeof this.prisma.chatMessage?.groupBy === 'function') {
      const grouped = await this.prisma.chatMessage.groupBy({
        by: ['roomId'],
        where: {
          roomId: { in: roomIds },
          senderId: { not: proUserId },
          isRead: false,
        },
        _count: { _all: true },
      });
      for (const row of grouped) {
        unreadMap.set(row.roomId, row._count._all);
      }
    }

    return quotes.map((q) => {
      const room = q.request.chatRooms[0] || null;
      return {
        id: q.id,
        requestId: q.requestId,
        proId: q.proId,
        estimatedPriceMinDzd: q.estimatedPriceMinDzd,
        estimatedPriceMaxDzd: q.estimatedPriceMaxDzd,
        message: q.message,
        status: q.status,
        leadCreditsPaid: q.leadCreditsPaid,
        createdAt: q.createdAt,
        chatRoomId: room?.id || null,
        messagesCount: room?._count?.messages ?? 0,
        unreadCount: room ? unreadMap.get(room.id) || 0 : 0,
        request: {
          id: q.request.id,
          urgency: q.request.urgency,
          status: q.request.status,
          createdAt: q.request.createdAt,
          expiresAt: q.request.expiresAt,
          service: q.request.service,
          wilaya: q.request.wilaya,
          commune: q.request.commune,
        },
      };
    });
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

    if (quote.status !== QuoteStatus.PENDING) {
      throw new BadRequestException(
        `Only PENDING quotes can be accepted (current status: ${quote.status})`,
      );
    }

    if (
      quote.request.status !== RequestStatus.OPEN &&
      quote.request.status !== RequestStatus.QUOTED
    ) {
      throw new BadRequestException(
        `Cannot accept a quote for a request in status '${quote.request.status}'`,
      );
    }

    // Atomic locked acceptance transaction (prevents double-accept races & invalid state transitions)
    let acceptedRoomId: string | null = null;
    await this.prisma.$transaction(async (tx) => {
      if (typeof tx.$queryRaw === 'function') {
        await tx.$queryRaw`SELECT id FROM service_requests WHERE id = ${quote.requestId}::uuid FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM quotes WHERE id = ${quoteId}::uuid FOR UPDATE`;
      }

      // 1. Conditionally accept this quote only if still PENDING
      const accepted = await tx.quote.updateMany({
        where: {
          id: quoteId,
          status: QuoteStatus.PENDING,
        },
        data: { status: QuoteStatus.ACCEPTED },
      });

      if (accepted.count !== 1) {
        throw new ConflictException('This quote is no longer pending or was already processed');
      }

      // 2. Conditionally mark request as ASSIGNED only if still OPEN or QUOTED
      const assigned = await tx.serviceRequest.updateMany({
        where: {
          id: quote.requestId,
          status: { in: [RequestStatus.OPEN, RequestStatus.QUOTED] },
        },
        data: { status: RequestStatus.ASSIGNED },
      });

      if (assigned.count !== 1) {
        throw new ConflictException('This service request is no longer accepting quote selections');
      }

      // 3. Decline all other PENDING quotes for this request
      await tx.quote.updateMany({
        where: {
          requestId: quote.requestId,
          id: { not: quoteId },
          status: QuoteStatus.PENDING,
        },
        data: { status: QuoteStatus.DECLINED },
      });

      // 4. Initialize Chat Room between Customer and Pro
      const room = await tx.chatRoom.upsert({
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
      acceptedRoomId = room?.id ?? null;
    });

    if (this.chatGateway && typeof this.prisma.chatRoom?.findMany === 'function') {
      const requestRooms = await this.prisma.chatRoom.findMany({
        where: { requestId: quote.requestId },
        select: { id: true },
      });
      await Promise.all(
        requestRooms.map((r) => this.chatGateway!.notifyRoomStateChange(r.id).catch(() => {})),
      );
    }

    // Return mutual contact connection
    return {
      success: true,
      message: 'Quote accepted! Direct phone contact is now unlocked and chat room is active.',
      quoteId: quote.id,
      requestStatus: RequestStatus.ASSIGNED,
      chatRoomId: acceptedRoomId,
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

  /**
   * Customer explicitly refuses / declines an artisan quote.
   * Locks the corresponding chat room so the artisan can no longer send messages.
   * Leaves the service request and competing quotes untouched.
   */
  async declineQuote(quoteId: string, customerUserId: string) {
    const quote = await this.prisma.quote.findUnique({
      where: { id: quoteId },
      include: {
        request: { select: { id: true, customerId: true, status: true } },
        pro: { select: { id: true, userId: true } },
      },
    });

    if (!quote) {
      throw new NotFoundException('Quote not found');
    }

    if (quote.request.customerId !== customerUserId) {
      throw new ForbiddenException('Only the customer who created the request can decline a quote');
    }

    if (quote.status !== QuoteStatus.PENDING) {
      throw new BadRequestException(
        `Only PENDING quotes can be declined (current status: ${quote.status})`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      if (typeof tx.$queryRaw === 'function') {
        await tx.$queryRaw`SELECT id FROM quotes WHERE id = ${quoteId}::uuid FOR UPDATE`;
      }

      const declined = await tx.quote.updateMany({
        where: {
          id: quoteId,
          status: QuoteStatus.PENDING,
        },
        data: { status: QuoteStatus.DECLINED },
      });

      if (declined.count !== 1) {
        throw new ConflictException('This quote is no longer pending or was already processed');
      }
    });

    const room =
      typeof this.prisma.chatRoom?.findUnique === 'function'
        ? await this.prisma.chatRoom.findUnique({
            where: {
              requestId_proId: {
                requestId: quote.requestId,
                proId: quote.proId,
              },
            },
            select: { id: true },
          })
        : null;

    if (room?.id && this.chatGateway) {
      await this.chatGateway.notifyRoomStateChange(room.id).catch(() => {});
    }

    return {
      success: true,
      quoteId: quote.id,
      status: QuoteStatus.DECLINED,
      chatRoomId: room?.id ?? null,
    };
  }
}
