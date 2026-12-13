import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Reviews & Ratings')
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit a verified review for a completed service request' })
  @ApiResponse({ status: 201, description: 'Review submitted and rating calculated' })
  async createReview(
    @CurrentUser('id') customerId: string,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.createReview(customerId, dto);
  }

  @Get('pro/:proId')
  @ApiOperation({ summary: 'Get all verified reviews for an artisan' })
  @ApiResponse({ status: 200, description: 'List of verified reviews' })
  async getReviewsForPro(@Param('proId') proId: string) {
    return this.reviewsService.getReviewsForPro(proId);
  }
}
