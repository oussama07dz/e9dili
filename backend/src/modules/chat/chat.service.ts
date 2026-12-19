import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { SendMessageDto } from './dto/send-message.dto';

@Injectable()
export class ChatService {
  constructor(private prisma: PrismaService) {}

  /**
   * Helper to verify if a user is an authorized participant of a ChatRoom.
   */
  async verifyParticipant(roomId: string, userId: string) {
    const room = await this.prisma.chatRoom.findUnique({
      where: { id: roomId },
      include: {
        request: { select: { customerId: true } },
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

    return {
      room,
      isCustomer,
      isPro,
    };
  }

  /**
   * Get all active chat rooms for the authenticated user (either customer or artisan).
   */
  async getUserRooms(userId: string) {
    // 1. Find as Customer
    const customerRooms = await this.prisma.chatRoom.findMany({
      where: {
        request: { customerId: userId },
      },
      include: {
        request: {
          select: {
            id: true,
            urgency: true,
            status: true,
            service: { select: { slug: true, nameFr: true, nameAr: true } },
            commune: { select: { nameFr: true, nameAr: true } },
          },
        },
        pro: {
          select: {
            id: true,
            businessName: true,
            ratingAvg: true,
            user: { select: { fullName: true, avatarUrl: true, phoneNumber: true } },
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // 2. Find as Pro
    const proProfile = await this.prisma.proProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    let proRooms: any[] = [];
    if (proProfile) {
      proRooms = await this.prisma.chatRoom.findMany({
        where: {
          proId: proProfile.id,
        },
        include: {
          request: {
            select: {
              id: true,
              urgency: true,
              status: true,
              service: { select: { slug: true, nameFr: true, nameAr: true } },
              commune: { select: { nameFr: true, nameAr: true } },
              customer: { select: { fullName: true, avatarUrl: true, phoneNumber: true } },
            },
          },
          pro: {
            select: {
              id: true,
              businessName: true,
            },
          },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    // Unify and format
    const allRooms = [
      ...customerRooms.map((r) => ({
        id: r.id,
        requestId: r.requestId,
        serviceName: r.request.service.nameFr,
        serviceSlug: r.request.service.slug,
        serviceNameFr: r.request.service.nameFr,
        serviceNameAr: r.request.service.nameAr,
        communeName: r.request.commune.nameFr,
        communeNameFr: r.request.commune.nameFr,
        communeNameAr: r.request.commune.nameAr,
        partner: {
          name: r.pro.businessName || r.pro.user.fullName,
          avatarUrl: r.pro.user.avatarUrl,
          phoneNumber: r.pro.user.phoneNumber,
          rating: r.pro.ratingAvg,
          role: 'PRO',
        },
        lastMessage: r.messages[0] || null,
        createdAt: r.createdAt,
      })),
      ...proRooms.map((r) => ({
        id: r.id,
        requestId: r.requestId,
        serviceName: r.request.service.nameFr,
        serviceSlug: r.request.service.slug,
        serviceNameFr: r.request.service.nameFr,
        serviceNameAr: r.request.service.nameAr,
        communeName: r.request.commune.nameFr,
        communeNameFr: r.request.commune.nameFr,
        communeNameAr: r.request.commune.nameAr,
        partner: {
          name: r.request.customer.fullName,
          avatarUrl: r.request.customer.avatarUrl,
          phoneNumber: r.request.customer.phoneNumber,
          role: 'CUSTOMER',
        },
        lastMessage: r.messages[0] || null,
        createdAt: r.createdAt,
      })),
    ];

    return allRooms.sort((a, b) => {
      const timeA = a.lastMessage?.createdAt || a.createdAt;
      const timeB = b.lastMessage?.createdAt || b.createdAt;
      return new Date(timeB).getTime() - new Date(timeA).getTime();
    });
  }

  /**
   * Get message history for a specific chat room.
   */
  async getRoomMessages(roomId: string, userId: string, limit = 50) {
    await this.verifyParticipant(roomId, userId);

    const safeLimit = Math.min(Math.max(Number.isFinite(limit) ? Math.trunc(limit) : 50, 1), 100);

    const messages = await this.prisma.chatMessage.findMany({
      where: { roomId },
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
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    });

    return messages.reverse();
  }

  /**
   * Save a new chat message into Supabase PostgreSQL.
   */
  async saveMessage(senderId: string, dto: SendMessageDto) {
    if (!dto.content?.trim() && !dto.attachmentUrl) {
      throw new BadRequestException('Message must contain either text content or an attachment');
    }

    await this.verifyParticipant(dto.roomId, senderId);

    const message = await this.prisma.chatMessage.create({
      data: {
        roomId: dto.roomId,
        senderId,
        content: dto.content?.trim() || null,
        attachmentUrl: dto.attachmentUrl || null,
        attachmentType: dto.attachmentType || null,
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

    return message;
  }

  /**
   * Mark all unread messages in the room as read.
   */
  async markMessagesAsRead(roomId: string, userId: string) {
    await this.verifyParticipant(roomId, userId);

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

    return { updatedCount: result.count };
  }
}
