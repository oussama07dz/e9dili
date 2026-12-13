import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../database/prisma.service';
import { MatchingService } from '../matching/matching.service';
import { CreateOrUpdateProProfileDto } from './dto/create-pro-profile.dto';
import { normalizeAlgerianPhone } from '../../common/utils/phone.util';
import { UserRole } from '@prisma/client';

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
    // 1. Validate Wilaya & Commune
    const commune = await this.prisma.commune.findUnique({
      where: { id: dto.communeId },
    });

    if (!commune || commune.wilayaCode !== dto.wilayaCode) {
      throw new BadRequestException(
        `Commune ID ${dto.communeId} does not belong to Wilaya ${dto.wilayaCode}`,
      );
    }

    const latitude = dto.latitude ?? commune.latitude;
    const longitude = dto.longitude ?? commune.longitude;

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

    // Guarantee user exists and upgrade CUSTOMER -> PRO (never downgrade ADMIN)
    const existingUser = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true },
    });
    if (!existingUser) {
      throw new NotFoundException('User not found');
    }

    const upgradedToPro = existingUser.role === UserRole.CUSTOMER;
    const userUpdateData: any = {};
    if (upgradedToPro) {
      userUpdateData.role = UserRole.PRO;
    }
    if (dto.phoneNumber) {
      userUpdateData.phoneNumber = normalizeAlgerianPhone(dto.phoneNumber);
    }
    if (Object.keys(userUpdateData).length > 0) {
      await this.prisma.user.update({
        where: { id: userId },
        data: userUpdateData,
      });
    }

    // 3. Upsert Pro Profile
    const proProfile = await this.prisma.proProfile.upsert({
      where: { userId },
      update: {
        businessName: dto.businessName.trim(),
        bio: dto.bio?.trim() || null,
        wilayaCode: dto.wilayaCode,
        communeId: dto.communeId,
        latitude,
        longitude,
        coverageRadiusKm: dto.coverageRadiusKm || 25,
      },
      create: {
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

    // 4. Sync Services
    await this.prisma.proService.deleteMany({
      where: { proId: proProfile.id },
    });

    await this.prisma.proService.createMany({
      data: serviceRecords.map((s) => ({
        proId: proProfile.id,
        serviceId: s.id,
      })),
    });

    // 5. Sync Explicit Commune Coverage (if provided)
    if (dto.coverageCommuneIds && dto.coverageCommuneIds.length > 0) {
      await this.prisma.proCommuneCoverage.deleteMany({
        where: { proId: proProfile.id },
      });

      await this.prisma.proCommuneCoverage.createMany({
        data: dto.coverageCommuneIds.map((cId) => ({
          proId: proProfile.id,
          communeId: cId,
        })),
        skipDuplicates: true,
      });
    }

    const updatedProfile = await this.getProfile(userId);
    if (upgradedToPro && updatedProfile) {
      const accessToken = this.jwtService.sign({
        sub: existingUser.id,
        email: existingUser.email,
        role: UserRole.PRO,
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

    if (!proProfile) {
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
