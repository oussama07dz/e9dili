import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AuthService } from '../auth/auth.service';
import { MatchingService } from '../matching/matching.service';
import { CreateRequestDto } from './dto/create-request.dto';
import { UrgencyLevel, RequestStatus, QuoteStatus } from '@prisma/client';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class RequestsService {
  constructor(
    private prisma: PrismaService,
    private authService: AuthService,
    private matchingService: MatchingService,
  ) {}

  async createRequest(dto: CreateRequestDto, currentUser?: any) {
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

    // 2. Validate Commune & Wilaya
    const commune = await this.prisma.commune.findUnique({
      where: { id: dto.communeId },
    });

    if (!commune || commune.wilayaCode !== dto.wilayaCode) {
      throw new BadRequestException(
        `Commune ID ${dto.communeId} is invalid or does not belong to Wilaya ${dto.wilayaCode}`,
      );
    }

    // Centroid fallback if coordinates not provided by browser geolocation
    const latitude = dto.latitude ?? commune.latitude;
    const longitude = dto.longitude ?? commune.longitude;

    // 3. Resolve Customer (Authenticated or Instant Frictionless Intake)
    let customerId: string;

    if (currentUser?.id) {
      customerId = currentUser.id;
    } else if (dto.customerInfo) {
      const customer = await this.authService.findOrCreateCustomer(
        dto.customerInfo.fullName,
        dto.customerInfo.phoneNumber,
        dto.customerInfo.email,
      );
      customerId = customer.id;
    } else {
      throw new BadRequestException(
        'Authentication required: Please provide customerInfo or a valid Bearer token',
      );
    }

    // 4. Calculate Expiration based on Urgency
    const now = new Date();
    const urgency = dto.urgency || UrgencyLevel.EMERGENCY;
    let expirationHours = 24;

    if (urgency === UrgencyLevel.TODAY) {
      expirationHours = 48;
    } else if (
      urgency === UrgencyLevel.THIS_WEEK ||
      urgency === UrgencyLevel.FLEXIBLE
    ) {
      expirationHours = 168; // 7 days
    }

    const expiresAt = new Date(now.getTime() + expirationHours * 60 * 60 * 1000);

    // 5. Create Request Record
    const serviceRequest = await this.prisma.serviceRequest.create({
      data: {
        customerId,
        serviceId: service.id,
        wilayaCode: dto.wilayaCode,
        communeId: dto.communeId,
        latitude,
        longitude,
        addressNotes: dto.addressNotes?.trim() || null,
        urgency,
        scheduledFor: dto.scheduledFor ? new Date(dto.scheduledFor) : null,
        intakeResponses: dto.intakeResponses || {},
        voiceNoteUrl: dto.voiceNoteUrl || null,
        photoUrls: dto.photoUrls || [],
        status: RequestStatus.OPEN,
        maxQuotesAllowed: 4,
        quotesReceivedCount: 0,
        expiresAt,
      },
      include: {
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
      },
    });

    // 6. PostGIS Spatial Match Calculation
    const matchedPros = await this.matchingService.findMatchingProsForRequest(serviceRequest.id);
    console.log(`📡 Dispatched request ${serviceRequest.id} to ${matchedPros.length} nearby qualified pros in Biskra`);

    return {
      ...serviceRequest,
      matchedProsCount: matchedPros.length,
    };
  }

  async getRequestById(id: string, viewerId?: string) {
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
                businessName: true,
                ratingAvg: true,
                reviewsCount: true,
                user: {
                  select: {
                    fullName: true,
                    avatarUrl: true,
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

    // ANTI-DISINTERMEDIATION PRIVACY RULE:
    // Mask phone number unless the viewer is the customer or an artisan whose quote was accepted
    const isOwner = viewerId && request.customerId === viewerId;
    const hasAcceptedQuote =
      viewerId &&
      request.quotes.some(
        (q) => q.pro.id === viewerId && q.status === QuoteStatus.ACCEPTED,
      );

    if (!isOwner && !hasAcceptedQuote) {
      return {
        ...request,
        customer: {
          id: request.customer.id,
          fullName: request.customer.fullName.split(' ')[0] + ' ***',
          phoneNumber: null, // Strictly hidden until quote acceptance
          avatarUrl: request.customer.avatarUrl,
        },
        addressNotes: null, // Strictly hidden before acceptance
      };
    }

    return request;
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
