import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { ProService } from './pro.service';
import { CreateOrUpdateProProfileDto } from './dto/create-pro-profile.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Pro / Artisan Portal')
@Controller('pro')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ProController {
  constructor(private readonly proService: ProService) {}

  @Get('profile')
  @Roles(UserRole.PRO, UserRole.ADMIN)
  @ApiOperation({ summary: 'Get current artisan profile and wallet credit balance' })
  @ApiResponse({ status: 200, description: 'Artisan profile with services and stats' })
  async getProfile(@CurrentUser('id') userId: string) {
    return this.proService.getProfile(userId);
  }

  @Post('profile')
  @Roles(UserRole.PRO, UserRole.CUSTOMER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Create or update artisan profile, services offered, and coverage radius' })
  @ApiResponse({ status: 200, description: 'Updated artisan profile' })
  async updateProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateOrUpdateProProfileDto,
  ) {
    return this.proService.createOrUpdateProfile(userId, dto);
  }

  @Get('leads')
  @Roles(UserRole.PRO, UserRole.ADMIN)
  @ApiOperation({
    summary: 'Get incoming matched leads for authenticated artisan',
    description:
      'Uses PostGIS spatial engine to match open requests within coverage radius and services offered. Enforces contact privacy.',
  })
  @ApiResponse({ status: 200, description: 'List of nearby customer repair leads with distance in km' })
  async getLeads(@CurrentUser('id') userId: string) {
    return this.proService.getLeads(userId);
  }

  @Patch('availability')
  @Roles(UserRole.PRO, UserRole.ADMIN)
  @ApiOperation({ summary: 'Toggle artisan online/available status for new leads' })
  async setAvailability(
    @CurrentUser('id') userId: string,
    @Body('isAvailable') isAvailable: boolean,
  ) {
    return this.proService.setAvailability(userId, isAvailable);
  }
}
