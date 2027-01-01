import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { QuotesService } from './quotes.service';
import { CreateQuoteDto } from './dto/create-quote.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { VerifiedEmailGuard } from '../../common/guards/verified-email.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Quoting (Devis Engine)')
@Controller('quotes')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class QuotesController {
  constructor(private readonly quotesService: QuotesService) {}

  @Post()
  @UseGuards(VerifiedEmailGuard)
  @Roles(UserRole.PRO)
  @ApiOperation({
    summary: 'Artisan submits a price estimate (Devis)',
    description:
      'Deducts 10 credits atomically from artisan wallet, checks KYC approval, and enforces max 4 quotes cap',
  })
  @ApiResponse({ status: 201, description: 'Quote successfully submitted' })
  @ApiResponse({ status: 400, description: 'Insufficient wallet credits or quote cap reached' })
  @ApiResponse({
    status: 403,
    description:
      'Artisan KYC not approved, or email address is not verified (EMAIL_NOT_VERIFIED)',
  })
  async submitQuote(
    @CurrentUser('id') proUserId: string,
    @Body() dto: CreateQuoteDto,
  ) {
    return this.quotesService.submitQuote(proUserId, dto);
  }

  @Get('my')
  @Roles(UserRole.PRO)
  @ApiOperation({ summary: 'Get all quotes submitted by the authenticated artisan with chat links' })
  @ApiResponse({ status: 200, description: 'List of artisan quotes with room IDs and unread counts' })
  async getMyQuotes(@CurrentUser('id') proUserId: string) {
    return this.quotesService.getMyQuotes(proUserId);
  }

  @Get('request/:requestId')
  @ApiOperation({ summary: 'Get quotes received for a specific service request' })
  @ApiParam({ name: 'requestId', description: 'Service Request UUID' })
  @ApiResponse({ status: 200, description: 'List of quotes' })
  async getQuotesForRequest(
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.quotesService.getQuotesForRequest(requestId, userId);
  }

  @Post(':id/accept')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({
    summary: 'Customer accepts an artisan quote',
    description:
      'Accepts the quote, declines competitor quotes, marks request as ASSIGNED, reveals direct phone contact, and opens chat room',
  })
  @ApiParam({ name: 'id', description: 'Quote UUID' })
  @ApiResponse({ status: 200, description: 'Quote accepted and mutual phone contact revealed' })
  async acceptQuote(
    @Param('id', new ParseUUIDPipe()) quoteId: string,
    @CurrentUser('id') customerUserId: string,
  ) {
    return this.quotesService.acceptQuote(quoteId, customerUserId);
  }

  @Post(':id/decline')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({
    summary: 'Customer declines an artisan quote',
    description:
      'Marks the quote as DECLINED and permanently blocks the artisan from sending further messages in that chat room.',
  })
  @ApiParam({ name: 'id', description: 'Quote UUID' })
  @ApiResponse({ status: 200, description: 'Quote declined and chat locked' })
  async declineQuote(
    @Param('id', new ParseUUIDPipe()) quoteId: string,
    @CurrentUser('id') customerUserId: string,
  ) {
    return this.quotesService.declineQuote(quoteId, customerUserId);
  }
}
