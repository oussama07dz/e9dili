import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { KycStatus, PaymentGateway } from '@prisma/client';
import { ReviewKycDto, ReviewSlipDto, SlipReviewAction } from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getPlatformStats() {
    const [totalUsers, totalPros, approvedPros, totalRequests, activeRequests, totalQuotes] =
      await Promise.all([
        this.prisma.user.count(),
        this.prisma.proProfile.count(),
        this.prisma.proProfile.count({ where: { kycStatus: KycStatus.APPROVED } }),
        this.prisma.serviceRequest.count(),
        this.prisma.serviceRequest.count({
          where: { status: { in: ['OPEN', 'QUOTED', 'ASSIGNED', 'IN_PROGRESS'] } },
        }),
        this.prisma.quote.count(),
      ]);

    const activeWilayas = await this.prisma.wilaya.count({ where: { isActive: true } });

    return {
      totalUsers,
      totalPros,
      approvedPros,
      totalRequests,
      activeRequests,
      totalQuotes,
      activeWilayas,
    };
  }

  // --- KYC REVIEW ---
  async getPendingKycSubmissions() {
    return this.prisma.proProfile.findMany({
      where: {
        kycStatus: { in: [KycStatus.PENDING, KycStatus.REJECTED] },
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phoneNumber: true,
            avatarUrl: true,
            createdAt: true,
          },
        },
        commune: { select: { nameAr: true, nameFr: true, postalCode: true } },
        wilaya: { select: { code: true, nameAr: true, nameFr: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async reviewKyc(proId: string, dto: ReviewKycDto) {
    const pro = await this.prisma.proProfile.findUnique({
      where: { id: proId },
    });

    if (!pro) {
      throw new NotFoundException('Artisan profile not found');
    }

    const updated = await this.prisma.proProfile.update({
      where: { id: proId },
      data: {
        kycStatus: dto.status,
        kycRejectionReason: dto.status === KycStatus.REJECTED ? dto.rejectionReason || 'Vérification non conforme' : null,
      },
      include: {
        user: { select: { fullName: true, phoneNumber: true, email: true } },
      },
    });

    return {
      success: true,
      proId: updated.id,
      artisanName: updated.user.fullName,
      kycStatus: updated.kycStatus,
      rejectionReason: updated.kycRejectionReason,
    };
  }

  // --- BARIDIMOB SLIPS REVIEW ---
  async getPendingSlips() {
    return this.prisma.walletTransaction.findMany({
      where: {
        paymentGateway: PaymentGateway.BARIDIMOB_OFFLINE,
      },
      include: {
        pro: {
          include: {
            user: { select: { fullName: true, phoneNumber: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async reviewSlip(txId: string, dto: ReviewSlipDto) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.walletTransaction.findUnique({
        where: { id: txId },
      });

      if (!existing) {
        throw new NotFoundException('Transaction not found');
      }

      if (existing.status !== 'PENDING') {
        throw new BadRequestException(
          `Transaction has already been reviewed (Current status: ${existing.status})`,
        );
      }

      const targetStatus =
        dto.action === SlipReviewAction.APPROVE ? 'COMPLETED' : 'REJECTED';

      const updated = await tx.walletTransaction.updateMany({
        where: {
          id: txId,
          status: 'PENDING',
        },
        data: {
          status: targetStatus,
          ...(dto.notes?.trim() ? { notes: dto.notes.trim() } : {}),
        },
      });

      if (updated.count !== 1) {
        throw new BadRequestException('Transaction has already been reviewed');
      }

      if (dto.action === SlipReviewAction.APPROVE) {
        await tx.proProfile.update({
          where: { id: existing.proId },
          data: {
            walletBalanceCredits: { increment: existing.creditsDelta },
          },
        });

        return {
          success: true,
          message: `Slip approved. ${existing.creditsDelta} credits added to artisan wallet.`,
          status: 'COMPLETED',
        };
      }

      return {
        success: true,
        message: 'Slip rejected.',
        status: 'REJECTED',
      };
    });
  }

  // --- WILAYAS MANAGEMENT ---
  async getAllWilayas() {
    return this.prisma.wilaya.findMany({
      orderBy: { code: 'asc' },
      include: {
        _count: { select: { communes: true, proProfiles: true } },
      },
    });
  }

  async toggleWilaya(code: number) {
    const wilaya = await this.prisma.wilaya.findUnique({
      where: { code },
    });

    if (!wilaya) {
      throw new NotFoundException(`Wilaya with code ${code} not found`);
    }

    const updated = await this.prisma.wilaya.update({
      where: { code },
      data: {
        isActive: !wilaya.isActive,
      },
    });

    return {
      code: updated.code,
      nameFr: updated.nameFr,
      nameAr: updated.nameAr,
      isActive: updated.isActive,
    };
  }
}
