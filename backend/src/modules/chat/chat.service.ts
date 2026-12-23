import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { KycStatus, QuoteStatus, RequestStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { MatchingService } from '../matching/matching.service';
import { RealtimeBroadcastService } from './realtime-broadcast.service';
import { SendMessageDto } from './dto/send-message.dto';
import { CreateRoomDto } from './dto/create-room.dto';

export const ANONYMOUS_CLIENT_NAME = 'Client Eqdili';
const ALLOWED_CHAT_ATTACHMENT_URL = /^(https?:\/\/|\/uploads\/(images|audio)\/)/i;
const PRIVATE_DOC_URL = /\/uploads\/documents\//i;
const ALLOWED_ATTACHMENT_TYPES = new Set(['IMAGE', 'VOICE_NOTE']);
const CLOSED_REQUEST_STATUSES = new Set<string>([
  RequestStatus.CANCELLED,
  RequestStatus.EXPIRED,
]);
const BLOCKED_QUOTE_STATUSES = new Set<string>([
  QuoteStatus.DECLINED,
  QuoteStatus.WITHDRAWN,
]);

const ROOM_FULL_INCLUDE = {
  request: {
    select: {
      id: true,
      customerId: true,
      urgency: true,
      status: true,
      addressNotes: true,
      maxQuotesAllowed: true,
      quotesReceivedCount: true,
      expiresAt: true,
      service: { select: { slug: true, nameFr: true, nameAr: true } },
      commune: { select: { nameFr: true, nameAr: true } },
      customer: {
        select: { id: true, fullName: true, avatarUrl: true, phoneNumber: true },
      },
      quotes: {
        select: {
          id: true,
          proId: true,
          status: true,
          estimatedPriceMinDzd: true,
          estimatedPriceMaxDzd: true,
          message: true,
          createdAt: true,
        },
      },
    },
  },
  pro: {
    select: {
      id: true,
      userId: true,
      businessName: true,
      ratingAvg: true,
      user: {
        select: { id: true, fullName: true, avatarUrl: true, phoneNumber: true },
      },
    },
  },
  messages: {
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    include: {
      sender: {
        select: { id: true, fullName: true, avatarUrl: true, role: true },
      },
    },
  },
  _count: {
    select: {
      messages: true,
    },
  },
};

export interface SavedMessageDispatch {
  roomId: string;
  senderId: string;
  customerUserId: string;
  proUserId: string;
  isContactUnlocked: boolean;
  message: any; // Role-safe view for the sender
  customerMessage: any; // Role-safe view for the customer
  proMessage: any; // Role-safe view for the artisan
}

@Injectable()
export class ChatService {
  constructor(
    private prisma: PrismaService,
    @Optional() private matchingService?: MatchingService,
    @Optional() private realtimeBroadcast?: RealtimeBroadcastService,
  ) {}

  private isContactUnlocked(quoteStatus?: string | null): boolean {
    return quoteStatus === QuoteStatus.ACCEPTED;
  }

  private computeCanSendMessage(
    viewerIsPro: boolean,
    quoteStatus: string | null | undefined,
    requestStatus: string | null | undefined,
    messagesCount: number,
  ): boolean {
    if (requestStatus && CLOSED_REQUEST_STATUSES.has(requestStatus)) {
      return false;
    }
    if (quoteStatus && BLOCKED_QUOTE_STATUSES.has(quoteStatus)) {
      return false;
    }
    // Business rule: The artisan must send the first message to open negotiation.
    if (!viewerIsPro && messagesCount === 0) {
      return false;
    }
    return true;
  }

  private maskMessageForViewer(
    msg: any,
    viewerIsPro: boolean,
    contactUnlocked: boolean,
    customerUserId: string,
  ) {
    if (!msg) return null;
    if (viewerIsPro && !contactUnlocked && msg.senderId === customerUserId && msg.sender) {
      return {
        ...msg,
        sender: {
          ...msg.sender,
          fullName: ANONYMOUS_CLIENT_NAME,
          avatarUrl: null,
        },
      };
    }
    return msg;
  }

  private sanitizeAttachment(
    attachmentUrl?: string,
    attachmentType?: string,
  ): { url: string | null; type: string | null } {
    const trimmedUrl = attachmentUrl?.trim() || null;
    if (!trimmedUrl) {
      return { url: null, type: null };
    }
    if (
      PRIVATE_DOC_URL.test(trimmedUrl) ||
      !ALLOWED_CHAT_ATTACHMENT_URL.test(trimmedUrl)
    ) {
      throw new BadRequestException(
        'attachmentUrl must be an uploaded public image or audio URL (data URIs and private documents are not allowed)',
      );
    }
    const normalizedType = attachmentType?.trim().toUpperCase() || '';
    if (!ALLOWED_ATTACHMENT_TYPES.has(normalizedType)) {
      throw new BadRequestException(
        'attachmentType must be IMAGE or VOICE_NOTE when attachmentUrl is provided',
      );
    }
    return { url: trimmedUrl, type: normalizedType };
  }

  private buildRoomSummary(
    room: any,
    viewerIsPro: boolean,
    unreadCount: number,
  ) {
    const quote = Array.isArray(room.request?.quotes)
      ? room.request.quotes.find((q: any) => q.proId === room.proId) || null
      : null;

    const quoteStatus: string = quote?.status || 'NONE';
    const requestStatus: string = room.request?.status || RequestStatus.OPEN;
    const contactUnlocked = this.isContactUnlocked(quote?.status);
    const messagesCount = room._count?.messages ?? (Array.isArray(room.messages) ? room.messages.length : 0);
    const canSendMessage = this.computeCanSendMessage(
      viewerIsPro,
      quote?.status,
      requestStatus,
      messagesCount,
    );

    const requestOpenForOffers =
      (requestStatus === RequestStatus.OPEN || requestStatus === RequestStatus.QUOTED) &&
      (room.request?.quotesReceivedCount ?? 0) < (room.request?.maxQuotesAllowed ?? 4) &&
      (!room.request?.expiresAt || new Date(room.request.expiresAt) > new Date());

    const canMakeOffer = Boolean(viewerIsPro && !quote && requestOpenForOffers);

    const rawLastMsg = Array.isArray(room.messages) ? room.messages[0] || null : null;
    const lastMessage = this.maskMessageForViewer(
      rawLastMsg,
      viewerIsPro,
      contactUnlocked,
      room.request.customerId,
    );

    const partner = viewerIsPro
      ? {
          name: contactUnlocked ? room.request.customer.fullName : ANONYMOUS_CLIENT_NAME,
          avatarUrl: contactUnlocked ? room.request.customer.avatarUrl : null,
          phoneNumber: contactUnlocked ? room.request.customer.phoneNumber : null,
          role: 'CUSTOMER',
          isContactUnlocked: contactUnlocked,
        }
      : {
          name: room.pro.businessName || room.pro.user.fullName,
          avatarUrl: room.pro.user.avatarUrl,
          phoneNumber: contactUnlocked ? room.pro.user.phoneNumber : null,
          rating: room.pro.ratingAvg,
          role: 'PRO',
          isContactUnlocked: contactUnlocked,
        };

    return {
      id: room.id,
      requestId: room.requestId,
      proId: room.proId,
      serviceName: room.request.service.nameFr,
      serviceSlug: room.request.service.slug,
      serviceNameFr: room.request.service.nameFr,
      serviceNameAr: room.request.service.nameAr,
      communeName: room.request.commune.nameFr,
      communeNameFr: room.request.commune.nameFr,
      communeNameAr: room.request.commune.nameAr,
      urgency: room.request.urgency,
      requestStatus,
      quoteId: quote?.id || null,
      quoteStatus,
      estimatedPriceMinDzd: quote?.estimatedPriceMinDzd ?? null,
      estimatedPriceMaxDzd: quote?.estimatedPriceMaxDzd ?? null,
      quoteMessage: quote?.message ?? null,
      isContactUnlocked: contactUnlocked,
      canSendMessage,
      canMakeOffer,
      messagesCount,
      unreadCount,
      realtimeTopic: this.realtimeBroadcast?.getRoomTopic(room.id) || null,
      partner,
      lastMessage,
      createdAt: room.createdAt,
    };
  }

  /**
   * Returns opaque user-level Supabase Realtime topic for inbox & unread badge pings.
   */
  getRealtimeTopics(userId: string): { enabled: boolean; userTopic: string | null } {
    const enabled = Boolean(this.realtimeBroadcast?.isEnabled());
    return {
      enabled,
      userTopic: this.realtimeBroadcast?.getUserTopic(userId) || null,
    };
  }

  private async getUnreadMap(roomIds: string[], userId: string): Promise<Map<string, number>> {
    const unreadMap = new Map<string, number>();
    if (roomIds.length === 0 || typeof this.prisma.chatMessage?.groupBy !== 'function') {
      return unreadMap;
    }
    const grouped = await this.prisma.chatMessage.groupBy({
      by: ['roomId'],
      where: {
        roomId: { in: roomIds },
        senderId: { not: userId },
        isRead: false,
      },
      _count: { _all: true },
    });
    for (const row of grouped) {
      unreadMap.set(row.roomId, row._count._all);
    }
    return unreadMap;
  }

  /**
   * Helper to verify if a user is an authorized participant of a ChatRoom.
   */
  async verifyParticipant(roomId: string, userId: string) {
    const room = await this.prisma.chatRoom.findUnique({
      where: { id: roomId },
      include: {
        request: {
          select: {
            id: true,
            customerId: true,
            status: true,
            quotes: {
              select: { id: true, proId: true, status: true },
            },
          },
        },
        pro: { select: { userId: true, id: true } },
      },
    });

    if (!room) {
      throw new NotFoundException(`Chat room with ID ${roomId} not found`);
    }

    const isCustomer = room.request.customerId === userId;
    const isPro = room.pro.userId === userId;

    if (!isCustomer && !isPro) {
      throw new ForbiddenException('You are not a participant in this chat room');
    }

    const matchingQuote = Array.isArray(room.request.quotes)
      ? room.request.quotes.find((q) => q.proId === room.proId) || null
      : null;

    return {
      room,
      isCustomer,
      isPro,
      quote: matchingQuote,
    };
  }

  /**
   * Initiates or retrieves a chat room.
   * - Approved matching PRO can initiate a pre-offer room on an open lead (to send the 1st message).
   * - CUSTOMER can only retrieve an already-existing room (artisan must start the conversation).
   */
  async initiateOrGetRoom(userId: string, dto: CreateRoomDto) {
    const proProfile = await this.prisma.proProfile.findUnique({
      where: { userId },
      select: { id: true, kycStatus: true },
    });

    // PRO flow: initiate or retrieve their own room for this request
    if (proProfile && (!dto.proId || dto.proId === proProfile.id)) {
      if (proProfile.kycStatus !== KycStatus.APPROVED) {
        throw new ForbiddenException(
          'Votre compte artisan doit être vérifié (KYC approuvé) pour contacter un client',
        );
      }

      const existing = await this.prisma.chatRoom.findUnique({
        where: {
          requestId_proId: {
            requestId: dto.requestId,
            proId: proProfile.id,
          },
        },
        include: ROOM_FULL_INCLUDE,
      });

      if (existing) {
        const unreadMap = await this.getUnreadMap([existing.id], userId);
        return this.buildRoomSummary(existing, true, unreadMap.get(existing.id) || 0);
      }

      const requestExists = await this.prisma.serviceRequest.findUnique({
        where: { id: dto.requestId },
        select: { id: true },
      });
      if (!requestExists) {
        throw new NotFoundException('Service request not found');
      }

      if (this.matchingService) {
        const eligible = await this.matchingService.isProEligibleForRequest(
          proProfile.id,
          dto.requestId,
        );
        if (!eligible) {
          throw new ForbiddenException(
            'You are not eligible to initiate a chat for this service request',
          );
        }
      }

      const created = await this.prisma.chatRoom.upsert({
        where: {
          requestId_proId: {
            requestId: dto.requestId,
            proId: proProfile.id,
          },
        },
        update: {},
        create: {
          requestId: dto.requestId,
          proId: proProfile.id,
        },
        include: ROOM_FULL_INCLUDE,
      });

      return this.buildRoomSummary(created, true, 0);
    }

    // CUSTOMER flow: may only open an existing room started by the artisan
    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: dto.requestId },
      select: { id: true, customerId: true },
    });

    if (!request) {
      throw new NotFoundException('Service request not found');
    }
    if (request.customerId !== userId) {
      throw new ForbiddenException('You are not authorized to access chats for this request');
    }
    if (!dto.proId) {
      throw new BadRequestException('proId is required when a customer opens a chat room');
    }

    const existing = await this.prisma.chatRoom.findUnique({
      where: {
        requestId_proId: {
          requestId: dto.requestId,
          proId: dto.proId,
        },
      },
      include: ROOM_FULL_INCLUDE,
    });

    if (!existing) {
      throw new ForbiddenException(
        'The artisan must start the conversation by sending the first message',
      );
    }

    const unreadMap = await this.getUnreadMap([existing.id], userId);
    return this.buildRoomSummary(existing, false, unreadMap.get(existing.id) || 0);
  }

  /**
   * Get all chat rooms for the authenticated user (customer or artisan),
   * strictly enforcing pre-acceptance privacy and hiding 0-message pre-offer drafts from customers.
   */
  async getUserRooms(userId: string) {
    const customerRooms = await this.prisma.chatRoom.findMany({
      where: {
        request: { customerId: userId },
      },
      include: ROOM_FULL_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    const proProfile = await this.prisma.proProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    const proRooms = proProfile
      ? await this.prisma.chatRoom.findMany({
          where: { proId: proProfile.id },
          include: ROOM_FULL_INCLUDE,
          orderBy: { createdAt: 'desc' },
        })
      : [];

    // Hide empty 0-message rooms from customers (artisan must send the 1st message).
    const visibleCustomerRooms = customerRooms.filter((r: any) => {
      const msgCount = r._count?.messages ?? (Array.isArray(r.messages) ? r.messages.length : 0);
      return msgCount > 0;
    });

    const allRoomIds = [
      ...visibleCustomerRooms.map((r) => r.id),
      ...proRooms.map((r) => r.id),
    ];
    const unreadMap = await this.getUnreadMap(allRoomIds, userId);

    const unified = [
      ...visibleCustomerRooms.map((r) =>
        this.buildRoomSummary(r, false, unreadMap.get(r.id) || 0),
      ),
      ...proRooms.map((r) =>
        this.buildRoomSummary(r, true, unreadMap.get(r.id) || 0),
      ),
    ];

    return unified.sort((a, b) => {
      const timeA = a.lastMessage?.createdAt || a.createdAt;
      const timeB = b.lastMessage?.createdAt || b.createdAt;
      return new Date(timeB).getTime() - new Date(timeA).getTime();
    });
  }

  /**
   * Get privacy-safe metadata for a single chat room.
   */
  async getRoomById(roomId: string, userId: string) {
    const { isPro } = await this.verifyParticipant(roomId, userId);
    const room = await this.prisma.chatRoom.findUnique({
      where: { id: roomId },
      include: ROOM_FULL_INCLUDE,
    });
    if (!room) {
      throw new NotFoundException(`Chat room with ID ${roomId} not found`);
    }
    const unreadMap = await this.getUnreadMap([roomId], userId);
    return this.buildRoomSummary(room, isPro, unreadMap.get(roomId) || 0);
  }

  /**
   * Internal helper for Socket.io gateway to push role-safe room_updated payloads.
   */
  async getRoomParticipantsAndSummaries(roomId: string) {
    const room = await this.prisma.chatRoom.findUnique({
      where: { id: roomId },
      include: ROOM_FULL_INCLUDE,
    });
    if (!room) return null;

    const customerUserId = room.request.customerId;
    const proUserId = room.pro.userId;

    const [custUnread, proUnread] = await Promise.all([
      this.getUnreadMap([roomId], customerUserId),
      this.getUnreadMap([roomId], proUserId),
    ]);

    return {
      customerUserId,
      proUserId,
      messagesCount: room._count?.messages ?? (Array.isArray(room.messages) ? room.messages.length : 0),
      customerRoom: this.buildRoomSummary(room, false, custUnread.get(roomId) || 0),
      proRoom: this.buildRoomSummary(room, true, proUnread.get(roomId) || 0),
    };
  }

  /**
   * Get total unread message count across all authorized conversations for nav badges.
   */
  async getTotalUnreadCount(userId: string): Promise<{ unreadCount: number }> {
    const proProfile = await this.prisma.proProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    const orFilters: any[] = [{ room: { request: { customerId: userId } } }];
    if (proProfile) {
      orFilters.push({ room: { proId: proProfile.id } });
    }

    const unreadCount = await this.prisma.chatMessage.count({
      where: {
        senderId: { not: userId },
        isRead: false,
        OR: orFilters,
      },
    });

    return { unreadCount };
  }

  /**
   * Get message history for a specific chat room with strict pre-acceptance masking.
   * When `after` is supplied (ISO-8601 timestamp), returns only newer messages in ascending order
   * so incremental realtime/fallback syncs transfer `[]` when nothing new arrived.
   */
  async getRoomMessages(roomId: string, userId: string, limit = 50, after?: string) {
    const { room, isPro, quote } = await this.verifyParticipant(roomId, userId);
    const contactUnlocked = this.isContactUnlocked(quote?.status);
    const safeLimit = Math.min(Math.max(Number.isFinite(limit) ? Math.trunc(limit) : 50, 1), 100);

    let afterDate: Date | null = null;
    if (after !== undefined && after.trim() !== '') {
      const parsed = new Date(after.trim());
      if (Number.isNaN(parsed.getTime())) {
        throw new BadRequestException('after query parameter must be a valid ISO-8601 timestamp');
      }
      afterDate = parsed;
    }

    const messages = await this.prisma.chatMessage.findMany({
      where: afterDate ? { roomId, createdAt: { gt: afterDate } } : { roomId },
      include: {
        sender: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: afterDate ? 'asc' : 'desc' },
      take: safeLimit,
    });

    const ordered = afterDate ? messages : messages.reverse();
    return ordered.map((m) =>
      this.maskMessageForViewer(m, isPro, contactUnlocked, room.request.customerId),
    );
  }

  /**
   * Save a new chat message into PostgreSQL, enforcing:
   * 1. Attachment safety (only uploaded image/audio URLs, no data URIs or private docs).
   * 2. Declined/closed room lock (blocks artisan permanently after offer refusal).
   * 3. Artisan-first-message rule (blocks customer on 0-message room).
   * Returns role-specific masked payloads for safe Socket.io dispatch.
   */
  async saveMessageWithDispatch(
    senderId: string,
    dto: SendMessageDto,
  ): Promise<SavedMessageDispatch> {
    const trimmedContent = dto.content?.trim() || null;
    const attachment = this.sanitizeAttachment(dto.attachmentUrl, dto.attachmentType);

    if (!trimmedContent && !attachment.url) {
      throw new BadRequestException('Message must contain either text content or an attachment');
    }

    const { room, isPro, quote } = await this.verifyParticipant(dto.roomId, senderId);
    const requestStatus = room.request.status;
    const quoteStatus = quote?.status || null;

    if (CLOSED_REQUEST_STATUSES.has(requestStatus)) {
      throw new ForbiddenException(
        'This request is closed. Further messages are no longer allowed.',
      );
    }

    if (quoteStatus && BLOCKED_QUOTE_STATUSES.has(quoteStatus)) {
      throw new ForbiddenException(
        'This offer was declined. You can no longer send messages in this conversation.',
      );
    }

    if (!isPro) {
      const existingCount = await this.prisma.chatMessage.count({
        where: { roomId: dto.roomId },
      });
      if (existingCount === 0) {
        throw new ForbiddenException(
          'The artisan must send the first message to start this conversation.',
        );
      }
    }

    const saved = await this.prisma.chatMessage.create({
      data: {
        roomId: dto.roomId,
        senderId,
        content: trimmedContent,
        attachmentUrl: attachment.url,
        attachmentType: attachment.type,
        isRead: false,
      },
      include: {
        sender: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            role: true,
          },
        },
      },
    });

    const contactUnlocked = this.isContactUnlocked(quoteStatus);
    const customerMessage = this.maskMessageForViewer(
      saved,
      false,
      contactUnlocked,
      room.request.customerId,
    );
    const proMessage = this.maskMessageForViewer(
      saved,
      true,
      contactUnlocked,
      room.request.customerId,
    );

    return {
      roomId: dto.roomId,
      senderId,
      customerUserId: room.request.customerId,
      proUserId: room.pro.userId,
      isContactUnlocked: contactUnlocked,
      message: isPro ? proMessage : customerMessage,
      customerMessage,
      proMessage,
    };
  }

  /**
   * Convenience wrapper returning the sender-scoped saved message view.
   */
  async saveMessage(senderId: string, dto: SendMessageDto) {
    const dispatch = await this.saveMessageWithDispatch(senderId, dto);
    return dispatch.message;
  }

  /**
   * Mark all unread incoming messages in the room as read.
   */
  async markMessagesAsRead(roomId: string, userId: string) {
    const { room } = await this.verifyParticipant(roomId, userId);

    const result = await this.prisma.chatMessage.updateMany({
      where: {
        roomId,
        senderId: { not: userId },
        isRead: false,
      },
      data: {
        isRead: true,
      },
    });

    return {
      updatedCount: result.count,
      customerUserId: room.request.customerId,
      proUserId: room.pro.userId,
    };
  }
}
