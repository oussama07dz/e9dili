import {
  Controller,
  Post,
  Patch,
  Body,
  Get,
  Param,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { RequestsService } from './requests.service';
import { CreateRequestDto } from './dto/create-request.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { VerifiedEmailGuard } from '../../common/guards/verified-email.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Service Requests (Intake Wizard)')
@Controller('requests')
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard, VerifiedEmailGuard)
  @Roles(UserRole.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Submit a new customer service request (with questionnaire responses & audio memo)',
    description:
      'Requires an authenticated Customer account. Enforces active wilaya/commune and JSON schema validation.',
  })
  @ApiResponse({ status: 201, description: 'Request created and ready for spatial dispatch' })
  @ApiResponse({ status: 400, description: 'Invalid input or commune/wilaya validation failed' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({
    status: 403,
    description:
      'Pro accounts cannot submit customer service requests, or email address is not verified (EMAIL_NOT_VERIFIED)',
  })
  async createRequest(
    @Body() dto: CreateRequestDto,
    @CurrentUser() currentUser: any,
  ) {
    return this.requestsService.createRequest(dto, currentUser);
  }

  @Get('my/history')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current customer request history' })
  @ApiResponse({ status: 200, description: 'List of customer requests with quote counts' })
  async getMyRequests(@CurrentUser('id') customerId: string) {
    return this.requestsService.getCustomerRequests(customerId);
  }

  @Patch(':id/complete')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mark an assigned service request as completed',
    description: 'Unlocks verified review submission and increments artisan completedJobsCount atomically.',
  })
  async completeRequest(
    @Param('id') id: string,
    @CurrentUser() currentUser: any,
  ) {
    return this.requestsService.completeRequest(id, currentUser);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER, UserRole.PRO, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get request details and received quotes',
    description:
      'Requires authentication and ownership/participation. Enforces anti-disintermediation privacy.',
  })
  @ApiParam({ name: 'id', description: 'Request UUID' })
  @ApiResponse({ status: 200, description: 'Request details' })
  @ApiResponse({ status: 403, description: 'Forbidden: Not authorized to view this request' })
  @ApiResponse({ status: 404, description: 'Request not found' })
  async getRequestById(
    @Param('id') id: string,
    @CurrentUser() currentUser: any,
  ) {
    return this.requestsService.getRequestById(id, currentUser);
  }
}
