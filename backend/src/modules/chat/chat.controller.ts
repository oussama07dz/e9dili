import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  UseGuards,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { ChatService } from './chat.service';
import { SendMessageBodyDto } from './dto/send-message-body.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Realtime Chat (Quote Negotiation)')
@Controller('chat')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get('rooms')
  @ApiOperation({ summary: 'Get all active chat rooms for current user (customer or artisan)' })
  @ApiResponse({ status: 200, description: 'List of chat rooms with last message and partner details' })
  async getRooms(@CurrentUser('id') userId: string) {
    return this.chatService.getUserRooms(userId);
  }

  @Get('rooms/:roomId/messages')
  @ApiOperation({ summary: 'Get paginated message history for a chat room' })
  @ApiParam({ name: 'roomId', description: 'Chat Room UUID' })
  @ApiQuery({ name: 'limit', required: false, example: 50 })
  @ApiResponse({ status: 200, description: 'Message history with sender details' })
  async getRoomMessages(
    @Param('roomId', new ParseUUIDPipe()) roomId: string,
    @CurrentUser('id') userId: string,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = limit ? Number(limit) : 50;
    return this.chatService.getRoomMessages(
      roomId,
      userId,
      Number.isFinite(parsedLimit) ? parsedLimit : 50,
    );
  }

  @Post('rooms/:roomId/messages')
  @ApiOperation({ summary: 'Send a message via HTTP REST (with optional media attachment)' })
  @ApiParam({ name: 'roomId', description: 'Chat Room UUID' })
  @ApiResponse({ status: 201, description: 'Message sent and persisted' })
  async sendMessage(
    @Param('roomId', new ParseUUIDPipe()) roomId: string,
    @CurrentUser('id') userId: string,
    @Body() body: SendMessageBodyDto,
  ) {
    return this.chatService.saveMessage(userId, {
      roomId,
      content: body.content,
      attachmentUrl: body.attachmentUrl,
      attachmentType: body.attachmentType,
    });
  }

  @Patch('rooms/:roomId/read')
  @ApiOperation({ summary: 'Mark all unread incoming messages in a room as read' })
  @ApiParam({ name: 'roomId', description: 'Chat Room UUID' })
  @ApiResponse({ status: 200, description: 'Unread messages marked as read' })
  async markAsRead(
    @Param('roomId', new ParseUUIDPipe()) roomId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.chatService.markMessagesAsRead(roomId, userId);
  }
}
