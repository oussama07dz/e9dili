import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  ParseIntPipe,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { ReviewKycDto, ReviewSlipDto } from './dto/admin.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Admin Portal & Moderation')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Platform KPIs and operational counts' })
  @ApiResponse({ status: 200, description: 'Summary statistics' })
  async getStats() {
    return this.adminService.getPlatformStats();
  }

  @Get('kyc/pending')
  @ApiOperation({ summary: 'List artisan profiles with PENDING or REJECTED KYC status' })
  @ApiResponse({ status: 200, description: 'Pending KYC submissions' })
  async getPendingKyc() {
    return this.adminService.getPendingKycSubmissions();
  }

  @Patch('kyc/:proId/review')
  @ApiOperation({ summary: 'Approve or reject artisan KYC verification' })
  @ApiResponse({ status: 200, description: 'KYC status updated' })
  async reviewKyc(
    @Param('proId', new ParseUUIDPipe()) proId: string,
    @Body() dto: ReviewKycDto,
  ) {
    return this.adminService.reviewKyc(proId, dto);
  }

  @Get('billing/slips')
  @ApiOperation({ summary: 'List offline BaridiMob receipt slips (defaults to PENDING; pass ?status=ALL for history)' })
  @ApiResponse({ status: 200, description: 'List of BaridiMob transactions' })
  async getSlips(@Query('status') status?: string) {
    return this.adminService.getPendingSlips(status);
  }

  @Patch('billing/slips/:txId/review')
  @ApiOperation({ summary: 'Approve or reject BaridiMob receipt slip and credit wallet atomically' })
  @ApiResponse({ status: 200, description: 'Slip reviewed and wallet updated' })
  async reviewSlip(
    @Param('txId', new ParseUUIDPipe()) txId: string,
    @Body() dto: ReviewSlipDto,
  ) {
    return this.adminService.reviewSlip(txId, dto);
  }

  @Get('geo/wilayas')
  @ApiOperation({ summary: 'Get all 58 wilayas with their activation status' })
  @ApiResponse({ status: 200, description: 'List of all 58 wilayas' })
  async getAllWilayas() {
    return this.adminService.getAllWilayas();
  }

  @Patch('geo/wilayas/:code/toggle')
  @ApiOperation({ summary: 'Toggle wilaya active status' })
  @ApiResponse({ status: 200, description: 'Wilaya activation status toggled' })
  async toggleWilaya(@Param('code', ParseIntPipe) code: number) {
    return this.adminService.toggleWilaya(code);
  }
}
