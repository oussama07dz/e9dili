import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { PushSubscriptionDto } from './dto/push-subscription.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Notifications (Web Push & Email)')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('push-subscribe')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Register browser Web Push VAPID subscription for the authenticated user' })
  @ApiResponse({ status: 200, description: 'Subscription saved' })
  async subscribe(
    @CurrentUser('id') userId: string,
    @Body() subscription: PushSubscriptionDto,
  ) {
    return this.notificationsService.savePushSubscription(userId, subscription);
  }
}
