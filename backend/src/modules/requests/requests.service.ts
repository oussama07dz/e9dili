import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { MatchingService } from '../matching/matching.service';
import { CreateRequestDto } from './dto/create-request.dto';
import { validateIntakeResponses } from '../../common/utils/intake-validator';
import { UrgencyLevel, RequestStatus, QuoteStatus, UserRole } from '@prisma/client';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_MEDIA_URL_REGEX = /^(https?:\/\/|\/uploads\/|\/api\/v1\/uploads\/)/i;

@Injectable()
export class RequestsService {
  private readonly logger = new Logger(RequestsService.name);

  constructor(
    private prisma: PrismaService,
    private matchingService: MatchingService,
  ) {}

  async createRequest(dto: CreateRequestDto, currentUser?: any) {
    if (!currentUser?.id) {
      throw new ForbiddenException(
        'Authentication required: Please sign in or create an account to submit a request',
      );
    }

    if (currentUser.role === UserRole.PRO) {
      throw new ForbiddenException(
        'Artisans cannot submit customer service requests from a Pro account',
      );
    }

    // 1. Resolve Service (supports slug or UUID)
    const isUuid = UUID_REGEX.test(dto.serviceSlug);
    const service = await this.prisma.service.findFirst({
      where: isUuid
        ? { id: dto.serviceSlug, isActive: true }
        : { slug: dto.serviceSlug, isActive: true },
    });

    if (!service) {
      throw new NotFoundException(`Service '${dto.serviceSlug}' is not available`);
    }

    // 1b. Validate intake questionnaire responses against service JSON Schema
    const sanitizedIntake = validateIntakeResponses(service.intakeSchema, dto.intakeResponses);

    // 1c. Validate optional media URLs (reject data URIs / arbitrary schemes)
    if (dto.voiceNoteUrl && !ALLOWED_MEDIA_URL_REGEX.test(dto.voiceNoteUrl.trim())) {
      throw new BadRequestException(
        'voiceNoteUrl must be an uploaded HTTP(S) or /uploads/ URL (data URIs are not allowed)',
      );
    }

    const sanitizedPhotos = (dto.photoUrls || []).map((url) => {
      const trimmed = (url || '').trim();
      if (!ALLOWED_MEDIA_URL_REGEX.test(trimmed) || trimmed.length > 500) {
        throw new BadRequestException(
          'Each photoUrl must be a valid uploaded HTTP(S) or /uploads/ URL',
        );
      }
      return trimmed;
    });

    let scheduledForDate: Date | null = null;
    if (dto.scheduledFor) {
      const parsed = new Date(dto.scheduledFor);
      if (Number.isNaN(parsed.getTime())) {
        throw new BadRequestException('scheduledFor must be a valid ISO-8601 date string');
      }
      scheduledForDate = parsed;
    }

    // 2. Validate Commune & Wilaya (including isActive flags)
    const commune = await this.prisma.commune.findUnique({
      where: { id: dto.communeId },
      include: { wilaya: true },
    });

    if (!commune || commune.wilayaCode !== dto.wilayaCode) {
      throw new BadRequestException(
        `Commune ID ${dto.communeId} is invalid or does not belong to Wilaya ${dto.wilayaCode}`,
      );
    }

    if (!commune.isActive || !commune.wilaya?.isActive) {
      throw new BadRequestException(
        'Eqdili is not yet active in this wilaya or commune',
      );
    }

    // Centroid fallback if coordinates not provided by browser geolocation
    const latitude = dto.latitude ?? commune.latitude;
    const longitude = dto.longitude ?? commune.longitude;

    // 3. Calculate Expiration based on Urgency (minimum 3-day open window)
    const now = new Date();
    const urgency = dto.urgency || UrgencyLevel.EMERGENCY;
    let expirationHours = 72; // 3 days

    if (
      urgency === UrgencyLevel.THIS_WEEK ||
      urgency === UrgencyLevel.FLEXIBLE
    ) {
      expirationHours = 168; // 7 days
    }

    const expiresAt = new Date(now.getTime() + expirationHours * 60 * 60 * 1000);

    const requestInclude = {
      service: {
        select: {
          slug: true,
          nameAr: true,
          nameFr: true,
          baseLeadCredits: true,
        },
      },
      wilaya: {
        select: {
          code: true,
          nameAr: true,
          nameFr: true,
        },
      },
      commune: {
        select: {
          id: true,
          nameAr: true,
          nameFr: true,
          postalCode: true,
        },
      },
    };

    const serviceRequest = await this.prisma.serviceRequest.create({
      data: {
        customerId: currentUser.id,
        serviceId: service.id,
        wilayaCode: dto.wilayaCode,
        communeId: dto.communeId,
        latitude,
        longitude,
        addressNotes: dto.addressNotes?.trim() || null,
        urgency,
        scheduledFor: scheduledForDate,
        intakeResponses: sanitizedIntake,
        voiceNoteUrl: dto.voiceNoteUrl?.trim() || null,
        photoUrls: sanitizedPhotos,
        status: RequestStatus.OPEN,
        maxQuotesAllowed: 4,
        quotesReceivedCount: 0,
        expiresAt,
      },
      include: requestInclude,
    });

    // 5. PostGIS Spatial Match Calculation
    const matchedPros = await this.matchingService.findMatchingProsForRequest(serviceRequest.id);
    this.logger.log(
      `Dispatched request ${serviceRequest.id} to ${matchedPros.length} nearby qualified pros (Wilaya ${serviceRequest.wilayaCode})`,
    );

    return {
      ...serviceRequest,
      matchedProsCount: matchedPros.length,
    };
  }

  /**
   * Transitions an ASSIGNED / IN_PROGRESS request to COMPLETED and increments
   * the accepted artisan's completedJobsCount atomically.
   */
  async completeRequest(id: string, currentUser: { id: string; role: UserRole }) {
    if (!UUID_REGEX.test(id)) {
      throw new BadRequestException('Invalid request ID format: expected UUID');
    }

    return this.prisma.$transaction(async (tx) => {
      const request = await tx.serviceRequest.findUnique({
        where: { id },
        include: {
          quotes: {
            where: { status: QuoteStatus.ACCEPTED },
            select: { id: true, proId: true },
          },
        },
      });

      if (!request) {
        throw new NotFoundException(`Service request with ID ${id} not found`);
      }

      if (request.customerId !== currentUser.id && currentUser.role !== UserRole.ADMIN) {
        throw new ForbiddenException('Only the owning customer can mark this request as completed');
      }

      if (
        request.status !== RequestStatus.ASSIGNED &&
        request.status !== RequestStatus.IN_PROGRESS
      ) {
        throw new BadRequestException(
          `Cannot complete a request with status '${request.status}'`,
        );
      }

      const updated = await tx.serviceRequest.updateMany({
        where: {
          id,
          status: { in: [RequestStatus.ASSIGNED, RequestStatus.IN_PROGRESS] },
        },
        data: { status: RequestStatus.COMPLETED },
      });

      if (updated.count !== 1) {
        throw new ConflictException('Service request was already completed or modified');
      }

      const acceptedQuote = request.quotes[0];
      if (acceptedQuote) {
        await tx.proProfile.update({
          where: { id: acceptedQuote.proId },
          data: { completedJobsCount: { increment: 1 } },
        });
      }

      return {
        success: true,
        id,
        status: RequestStatus.COMPLETED,
      };
    });
  }

  async getRequestById(id: string, currentUser?: { id: string; role: UserRole }) {
    if (!UUID_REGEX.test(id)) {
      throw new BadRequestException(`Invalid request ID format: expected UUID`);
    }

    const request = await this.prisma.serviceRequest.findUnique({
      where: { id },
      include: {
        customer: {
          select: {
            id: true,
            fullName: true,
            phoneNumber: true,
            avatarUrl: true,
          },
        },
        service: true,
        wilaya: true,
        commune: true,
        chatRooms: {
          select: {
            id: true,
            proId: true,
            _count: {
              select: {
                messages: true,
              },
            },
          },
        },
        quotes: {
          select: {
            id: true,
            proId: true,
            estimatedPriceMinDzd: true,
            estimatedPriceMaxDzd: true,
            message: true,
            status: true,
            createdAt: true,
            pro: {
              select: {
                id: true,
                userId: true,
                businessName: true,
                ratingAvg: true,
                reviewsCount: true,
                user: {
                  select: {
                    fullName: true,
                    avatarUrl: true,
                    phoneNumber: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!request) {
      throw new NotFoundException(`Service request with ID ${id} not found`);
    }

    const viewerId = currentUser?.id;
    const isAdmin = currentUser?.role === UserRole.ADMIN;
    const isOwner = Boolean(viewerId && request.customerId === viewerId);
    const proQuote =
      currentUser?.role === UserRole.PRO && viewerId
        ? request.quotes.find((q) => q.pro?.userId === viewerId)
        : null;

    if (!isAdmin && !isOwner && !proQuote) {
      throw new ForbiddenException('You are not authorized to view this service request');
    }

    // ANTI-DISINTERMEDIATION PRIVACY RULE:
    // Mask pro phone numbers on quotes unless that quote was accepted.
    const sanitizeQuote = (q: any) => ({
      ...q,
      pro: {
        ...q.pro,
        user: {
          ...q.pro.user,
          phoneNumber:
            q.status === QuoteStatus.ACCEPTED ? q.pro.user?.phoneNumber || null : null,
        },
      },
    });

    if (isOwner || isAdmin) {
      const quotedProIds = new Set(request.quotes.map((q) => q.proId));
      const visibleChatRooms = request.chatRooms
        .filter((r: any) => (r._count?.messages ?? 1) > 0 || quotedProIds.has(r.proId))
        .map((r: any) => ({ id: r.id, proId: r.proId }));

      return {
        ...request,
        quotes: request.quotes.map(sanitizeQuote),
        chatRooms: visibleChatRooms,
      };
    }

    // Quoting Pro view: never expose customer name, avatar, phone, or street address before acceptance.
    // The pro may always see their own chat room to negotiate before acceptance (or view declined history).
    const isAccepted = proQuote!.status === QuoteStatus.ACCEPTED;
    const filteredChatRooms = request.chatRooms
      .filter((r: any) => r.proId === proQuote!.proId)
      .map((r: any) => ({ id: r.id, proId: r.proId }));

    return {
      ...request,
      customer: isAccepted
        ? request.customer
        : {
            id: request.customer.id,
            fullName: 'Client Eqdili',
            phoneNumber: null,
            avatarUrl: null,
          },
      addressNotes: isAccepted ? request.addressNotes : null,
      quotes: [sanitizeQuote(proQuote)],
      chatRooms: filteredChatRooms,
    };
  }

  async getCustomerRequests(customerId: string) {
    return this.prisma.serviceRequest.findMany({
      where: { customerId },
      include: {
        service: true,
        commune: true,
        wilaya: true,
        quotes: {
          select: {
            id: true,
            status: true,
            estimatedPriceMinDzd: true,
            estimatedPriceMaxDzd: true,
            pro: {
              select: {
                businessName: true,
                ratingAvg: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
