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
import { ChatGateway } from './chat.gateway';
import { SendMessageBodyDto } from './dto/send-message-body.dto';
import { CreateRoomDto } from './dto/create-room.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Realtime Chat (Quote Negotiation)')
@Controller('chat')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly chatGateway: ChatGateway,
  ) {}

  @Post('rooms')
  @ApiOperation({
    summary: 'Initiate or retrieve a chat room for a service request',
    description:
      'Approved matching artisans may open a pre-offer chat room to send the first message. Customers can only open an existing room started by the artisan.',
  })
  @ApiResponse({ status: 201, description: 'Chat room metadata (privacy-safe)' })
  async createOrGetRoom(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateRoomDto,
  ) {
    return this.chatService.initiateOrGetRoom(userId, dto);
  }

  @Get('rooms')
  @ApiOperation({ summary: 'Get all active chat rooms for current user (customer or artisan)' })
  @ApiResponse({ status: 200, description: 'List of chat rooms with last message, unread count, and partner details' })
  async getRooms(@CurrentUser('id') userId: string) {
    return this.chatService.getUserRooms(userId);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Get total unread chat messages count for current user' })
  @ApiResponse({ status: 200, description: 'Total unread count' })
  async getUnreadCount(@CurrentUser('id') userId: string) {
    return this.chatService.getTotalUnreadCount(userId);
  }

  @Get('realtime-topics')
  @ApiOperation({ summary: 'Get opaque HMAC Supabase Realtime topic for current user inbox/badges' })
  @ApiResponse({ status: 200, description: 'Realtime availability and opaque user topic' })
  getRealtimeTopics(@CurrentUser('id') userId: string) {
    return this.chatService.getRealtimeTopics(userId);
  }

  @Get('rooms/:roomId')
  @ApiOperation({ summary: 'Get privacy-safe metadata for a single chat room' })
  @ApiParam({ name: 'roomId', description: 'Chat Room UUID' })
  @ApiResponse({ status: 200, description: 'Room summary with quote status and permissions' })
  async getRoomById(
    @Param('roomId', new ParseUUIDPipe()) roomId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.chatService.getRoomById(roomId, userId);
  }

  @Get('rooms/:roomId/messages')
  @ApiOperation({ summary: 'Get paginated message history for a chat room' })
  @ApiParam({ name: 'roomId', description: 'Chat Room UUID' })
  @ApiQuery({ name: 'limit', required: false, example: 50 })
  @ApiQuery({ name: 'after', required: false, description: 'ISO-8601 timestamp to fetch only newer messages' })
  @ApiResponse({ status: 200, description: 'Message history with sender details' })
  async getRoomMessages(
    @Param('roomId', new ParseUUIDPipe()) roomId: string,
    @CurrentUser('id') userId: string,
    @Query('limit') limit?: string,
    @Query('after') after?: string,
  ) {
    const parsedLimit = limit ? Number(limit) : 50;
    return this.chatService.getRoomMessages(
      roomId,
      userId,
      Number.isFinite(parsedLimit) ? parsedLimit : 50,
      after,
    );
  }

  @Post('rooms/:roomId/messages')
  @ApiOperation({ summary: 'Send a message via HTTP REST (with optional image or voice memo attachment)' })
  @ApiParam({ name: 'roomId', description: 'Chat Room UUID' })
  @ApiResponse({ status: 201, description: 'Message sent and persisted' })
  async sendMessage(
    @Param('roomId', new ParseUUIDPipe()) roomId: string,
    @CurrentUser('id') userId: string,
    @Body() body: SendMessageBodyDto,
  ) {
    const dispatch = await this.chatService.saveMessageWithDispatch(userId, {
      roomId,
      content: body.content,
      attachmentUrl: body.attachmentUrl,
      attachmentType: body.attachmentType,
    });
    await this.chatGateway.emitNewMessage(dispatch);
    return dispatch.message;
  }

  @Patch('rooms/:roomId/read')
  @ApiOperation({ summary: 'Mark all unread incoming messages in a room as read' })
  @ApiParam({ name: 'roomId', description: 'Chat Room UUID' })
  @ApiResponse({ status: 200, description: 'Unread messages marked as read' })
  async markAsRead(
    @Param('roomId', new ParseUUIDPipe()) roomId: string,
    @CurrentUser('id') userId: string,
  ) {
    const result = await this.chatService.markMessagesAsRead(roomId, userId);
    await this.chatGateway.emitRoomRead(roomId, userId, result.updatedCount);
    return { updatedCount: result.updatedCount };
  }
}
