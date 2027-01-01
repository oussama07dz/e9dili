import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../database/prisma.service';
import { MatchingService } from '../matching/matching.service';
import { CreateOrUpdateProProfileDto } from './dto/create-pro-profile.dto';
import { normalizeAlgerianPhone } from '../../common/utils/phone.util';
import { computePasswordVersion } from '../../common/utils/env.util';
import { KycStatus, PaymentGateway, TransactionType, UserRole } from '@prisma/client';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ProService {
  constructor(
    private prisma: PrismaService,
    private matchingService: MatchingService,
    private jwtService: JwtService,
  ) {}

  async getProfile(userId: string) {
    const profile = await this.prisma.proProfile.findUnique({
      where: { userId },
      include: {
        wilaya: true,
        commune: true,
        services: {
          include: {
            service: true,
          },
        },
        coverageCommunes: {
          include: {
            commune: true,
          },
        },
      },
    });

    // Return null if artisan has not completed onboarding yet
    return profile || null;
  }

  async createOrUpdateProfile(userId: string, dto: CreateOrUpdateProProfileDto) {
    // 1. Validate Wilaya & Commune (must exist, match, and be active)
    const commune = await this.prisma.commune.findUnique({
      where: { id: dto.communeId },
      include: { wilaya: true },
    });

    if (!commune || commune.wilayaCode !== dto.wilayaCode) {
      throw new BadRequestException(
        `Commune ID ${dto.communeId} does not belong to Wilaya ${dto.wilayaCode}`,
      );
    }

    if (!commune.isActive || !commune.wilaya?.isActive) {
      throw new BadRequestException(
        'Eqdili is not yet active in this wilaya or commune',
      );
    }

    const latitude = dto.latitude ?? commune.latitude;
    const longitude = dto.longitude ?? commune.longitude;

    // 1b. Validate optional explicit coverage commune IDs belong to active wilayas/communes
    let uniqueCoverageIds: number[] | undefined = undefined;
    if (dto.coverageCommuneIds !== undefined) {
      uniqueCoverageIds = Array.from(
        new Set(dto.coverageCommuneIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)),
      );
      if (uniqueCoverageIds.length > 0) {
        const activeCoverageCommunes = await this.prisma.commune.findMany({
          where: {
            id: { in: uniqueCoverageIds },
            isActive: true,
            wilaya: { isActive: true },
          },
          select: { id: true },
        });
        if (activeCoverageCommunes.length !== uniqueCoverageIds.length) {
          throw new BadRequestException(
            'One or more coverage communes are invalid or belong to an inactive wilaya',
          );
        }
      }
    }

    // 2. Resolve Services
    const serviceRecords = await this.prisma.service.findMany({
      where: {
        OR: [
          { slug: { in: dto.serviceSlugs } },
          { id: { in: dto.serviceSlugs.filter((s) => UUID_REGEX.test(s)) } },
        ],
        isActive: true,
      },
    });

    if (serviceRecords.length === 0) {
      throw new BadRequestException('At least one valid active service must be selected');
    }

    const normalizedPhone = dto.phoneNumber
      ? normalizeAlgerianPhone(dto.phoneNumber)
      : undefined;

    if (normalizedPhone) {
      const phoneConflict = await this.prisma.user.findFirst({
        where: {
          phoneNumber: normalizedPhone,
          id: { not: userId },
        },
        select: { id: true },
      });
      if (phoneConflict) {
        throw new ConflictException('Phone number is already in use by another account');
      }
    }

    // 3. Atomic transaction: role upgrade guard + profile upsert + welcome credits ledger + services + coverage
    const { upgradedToPro, userRecord } = await this.prisma.$transaction(async (tx) => {
      const existingUser = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, role: true, phoneNumber: true, passwordHash: true },
      });
      if (!existingUser) {
        throw new NotFoundException('User not found');
      }

      const willUpgradeToPro = existingUser.role === UserRole.CUSTOMER;
      if (willUpgradeToPro) {
        const customerRequestsCount = await tx.serviceRequest.count({
          where: { customerId: userId },
        });
        if (customerRequestsCount > 0) {
          throw new ForbiddenException(
            'Customer accounts with existing service requests cannot convert into a Pro account. Please register a dedicated Pro account.',
          );
        }
      }

      const userUpdateData: any = {};
      if (willUpgradeToPro) {
        userUpdateData.role = UserRole.PRO;
      }
      if (normalizedPhone) {
        userUpdateData.phoneNumber = normalizedPhone;
      }
      if (Object.keys(userUpdateData).length > 0) {
        await tx.user.update({
          where: { id: userId },
          data: userUpdateData,
        });
      }

      const existingPro = await tx.proProfile.findUnique({
        where: { userId },
        select: {
          id: true,
          kycStatus: true,
          businessName: true,
          wilayaCode: true,
          communeId: true,
        },
      });

      const identityChanged = Boolean(
        existingPro &&
          existingPro.kycStatus === KycStatus.APPROVED &&
          ((normalizedPhone && normalizedPhone !== existingUser.phoneNumber) ||
            dto.businessName.trim() !== existingPro.businessName ||
            dto.wilayaCode !== existingPro.wilayaCode ||
            dto.communeId !== existingPro.communeId),
      );

      const proProfile = existingPro
        ? await tx.proProfile.update({
            where: { userId },
            data: {
              businessName: dto.businessName.trim(),
              bio: dto.bio?.trim() || null,
              wilayaCode: dto.wilayaCode,
              communeId: dto.communeId,
              latitude,
              longitude,
              coverageRadiusKm: dto.coverageRadiusKm || 25,
              ...(identityChanged ? { kycStatus: KycStatus.PENDING } : {}),
            },
          })
        : await tx.proProfile.create({
            data: {
              userId,
              businessName: dto.businessName.trim(),
              bio: dto.bio?.trim() || null,
              wilayaCode: dto.wilayaCode,
              communeId: dto.communeId,
              latitude,
              longitude,
              coverageRadiusKm: dto.coverageRadiusKm || 25,
              walletBalanceCredits: 100, // 100 welcome credits on signup
            },
          });

      // Atomic welcome bonus audit record on new Pro profile creation
      if (!existingPro) {
        await tx.walletTransaction.create({
          data: {
            proId: proProfile.id,
            type: TransactionType.WALLET_RECHARGE,
            creditsDelta: 100,
            amountDzd: 0,
            paymentGateway: PaymentGateway.PROMO_BONUS,
            notes: 'Welcome bonus credits',
            status: 'COMPLETED',
          },
        });
      }

      // Sync Services
      await tx.proService.deleteMany({
        where: { proId: proProfile.id },
      });
      await tx.proService.createMany({
        data: serviceRecords.map((s) => ({
          proId: proProfile.id,
          serviceId: s.id,
        })),
      });

      // Sync Explicit Commune Coverage (including clearing to empty [])
      if (uniqueCoverageIds !== undefined) {
        await tx.proCommuneCoverage.deleteMany({
          where: { proId: proProfile.id },
        });
        if (uniqueCoverageIds.length > 0) {
          await tx.proCommuneCoverage.createMany({
            data: uniqueCoverageIds.map((cId) => ({
              proId: proProfile.id,
              communeId: cId,
            })),
            skipDuplicates: true,
          });
        }
      }

      return { upgradedToPro: willUpgradeToPro, userRecord: existingUser };
    });

    const updatedProfile = await this.getProfile(userId);
    if (upgradedToPro && updatedProfile) {
      const accessToken = this.jwtService.sign({
        sub: userRecord.id,
        email: userRecord.email,
        role: UserRole.PRO,
        pver: computePasswordVersion(userRecord.passwordHash),
      });
      return {
        ...updatedProfile,
        accessToken,
      };
    }

    return updatedProfile;
  }

  async getLeads(userId: string) {
    const proProfile = await this.prisma.proProfile.findUnique({
      where: { userId },
    });

    if (!proProfile || proProfile.kycStatus !== KycStatus.APPROVED) {
      return [];
    }

    return this.matchingService.getLeadsForPro(proProfile.id);
  }

  async setAvailability(userId: string, isAvailable: boolean) {
    const proProfile = await this.prisma.proProfile.findUnique({
      where: { userId },
    });

    if (!proProfile) {
      return { isAvailable };
    }

    return this.prisma.proProfile.update({
      where: { id: proProfile.id },
      data: { isAvailable },
    });
  }
}
