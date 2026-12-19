import {
  Controller,
  Get,
  Post,
  Body,
  Headers,
  Param,
  HttpCode,
  BadRequestException,
  UseGuards,
  Req,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiHeader,
} from '@nestjs/swagger';
import { BillingService } from './billing.service';
import { RechargePackDto } from './dto/recharge-pack.dto';
import { BaridimobSlipDto } from './dto/baridimob-slip.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Billing & Credit Wallet (Chargily Pay v2)')
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('packs')
  @ApiOperation({ summary: 'List available Pro credit packs and pricing in DZD' })
  @ApiResponse({ status: 200, description: 'Credit recharge packs' })
  getCreditPacks() {
    return this.billingService.getCreditPacks();
  }

  @Get('wallet')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PRO, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current artisan wallet balance and ledger transaction history' })
  @ApiResponse({ status: 200, description: 'Artisan wallet and transaction history' })
  async getWallet(@CurrentUser('id') proUserId: string) {
    return this.billingService.getWallet(proUserId);
  }

  @Post('recharge-pack')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PRO, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Generate Chargily Pay v2 checkout session for Carte Edahabia / CIB',
  })
  @ApiResponse({ status: 201, description: 'Checkout URL for payment' })
  async rechargePack(
    @CurrentUser('id') proUserId: string,
    @Body() dto: RechargePackDto,
  ) {
    return this.billingService.createRechargeCheckout(proUserId, dto);
  }

  @Post('sandbox/confirm/:checkoutId')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PRO, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Complete a mock Chargily sandbox checkout (development only)' })
  async confirmSandboxCheckout(
    @CurrentUser('id') proUserId: string,
    @Param('checkoutId') checkoutId: string,
  ) {
    return this.billingService.confirmSandboxCheckout(proUserId, checkoutId);
  }

  @Post('chargily-webhook')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Chargily Pay v2 Webhook listener (HMAC SHA-256 signature verified)',
    description: 'Processes checkout.paid events and idempotently credits artisan wallets',
  })
  @ApiHeader({ name: 'signature', description: 'HMAC SHA-256 hex signature from Chargily' })
  @ApiResponse({ status: 200, description: 'Webhook acknowledged' })
  async handleWebhook(
    @Req() req: any,
    @Headers('signature') signature: string,
  ) {
    if (!req.rawBody) {
      throw new BadRequestException('Raw request body is required for webhook signature verification');
    }
    return this.billingService.handleChargilyWebhook(req.rawBody, signature);
  }

  @Post('baridimob-slip')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PRO, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Upload offline BaridiMob / CCP transfer receipt slip for unbanked artisans',
  })
  @ApiResponse({ status: 201, description: 'Receipt submitted for admin validation' })
  async uploadBaridimobSlip(
    @CurrentUser('id') proUserId: string,
    @Body() dto: BaridimobSlipDto,
  ) {
    return this.billingService.uploadBaridimobSlip(proUserId, dto);
  }
}
