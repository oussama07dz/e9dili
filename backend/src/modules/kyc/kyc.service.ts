import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { SubmitKycDto } from './dto/submit-kyc.dto';
import { assertDocumentOwnedBy, signPrivateDocumentUrl } from '../uploads/uploads.service';
import { KycStatus } from '@prisma/client';

@Injectable()
export class KycService {
  constructor(private readonly prisma: PrismaService) {}

  async submitKyc(userId: string, dto: SubmitKycDto) {
    const proProfile = await this.prisma.proProfile.findUnique({
      where: { userId },
    });

    if (!proProfile) {
      throw new NotFoundException('Artisan profile not found for current user');
    }

    if (proProfile.kycStatus === KycStatus.APPROVED) {
      throw new BadRequestException('Artisan KYC is already approved');
    }

    const idCardFrontUrl = assertDocumentOwnedBy(dto.idCardFrontUrl, userId, 'idCardFrontUrl');
    const idCardBackUrl = assertDocumentOwnedBy(dto.idCardBackUrl, userId, 'idCardBackUrl');
    const artisanCardUrl = dto.artisanCardUrl
      ? assertDocumentOwnedBy(dto.artisanCardUrl, userId, 'artisanCardUrl')
      : null;

    const updated = await this.prisma.proProfile.update({
      where: { id: proProfile.id },
      data: {
        kycStatus: KycStatus.PENDING,
        kycNinNumber: dto.ninNumber.trim(),
        kycIdCardFrontUrl: idCardFrontUrl,
        kycIdCardBackUrl: idCardBackUrl,
        kycArtisanCardUrl: artisanCardUrl,
        kycRejectionReason: null,
      },
      select: {
        id: true,
        businessName: true,
        kycStatus: true,
        kycNinNumber: true,
        kycIdCardFrontUrl: true,
        kycIdCardBackUrl: true,
        kycArtisanCardUrl: true,
        updatedAt: true,
      },
    });

    return {
      message: 'KYC documents submitted successfully and are now under review',
      profile: {
        ...updated,
        kycIdCardFrontUrl: signPrivateDocumentUrl(updated.kycIdCardFrontUrl),
        kycIdCardBackUrl: signPrivateDocumentUrl(updated.kycIdCardBackUrl),
        kycArtisanCardUrl: signPrivateDocumentUrl(updated.kycArtisanCardUrl),
      },
    };
  }

  async getKycStatus(userId: string) {
    const proProfile = await this.prisma.proProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        businessName: true,
        kycStatus: true,
        kycNinNumber: true,
        kycIdCardFrontUrl: true,
        kycIdCardBackUrl: true,
        kycArtisanCardUrl: true,
        kycRejectionReason: true,
      },
    });

    if (!proProfile) {
      return {
        id: null,
        businessName: null,
        kycStatus: KycStatus.UNSUBMITTED,
        kycNinNumber: null,
        kycIdCardFrontUrl: null,
        kycIdCardBackUrl: null,
        kycArtisanCardUrl: null,
        kycRejectionReason: null,
        isComplete: false,
      };
    }

    return {
      ...proProfile,
      kycIdCardFrontUrl: signPrivateDocumentUrl(proProfile.kycIdCardFrontUrl),
      kycIdCardBackUrl: signPrivateDocumentUrl(proProfile.kycIdCardBackUrl),
      kycArtisanCardUrl: signPrivateDocumentUrl(proProfile.kycArtisanCardUrl),
      isComplete: true,
    };
  }
}
