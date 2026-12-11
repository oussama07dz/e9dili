import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { KycService } from './kyc.service';
import { SubmitKycDto } from './dto/submit-kyc.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Artisan KYC Verification')
@Controller('pro/kyc')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class KycController {
  constructor(private readonly kycService: KycService) {}

  @Post()
  @Roles(UserRole.PRO, UserRole.CUSTOMER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Submit Algerian Biometric CNI and artisan credentials for KYC verification' })
  @ApiResponse({ status: 200, description: 'Documents submitted for review' })
  async submitKyc(
    @CurrentUser('id') userId: string,
    @Body() dto: SubmitKycDto,
  ) {
    return this.kycService.submitKyc(userId, dto);
  }

  @Get('status')
  @Roles(UserRole.PRO, UserRole.ADMIN)
  @ApiOperation({ summary: 'Get current artisan KYC verification status and documents' })
  @ApiResponse({ status: 200, description: 'Current KYC status' })
  async getStatus(@CurrentUser('id') userId: string) {
    return this.kycService.getKycStatus(userId);
  }
}
