import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ChatService } from './chat.service';
import { SendMessageDto } from './dto/send-message.dto';
import { PrismaService } from '../../database/prisma.service';
import { computePasswordVersion, getJwtSecret, isOriginAllowed } from '../../common/utils/env.util';

@WebSocketGateway({
  cors: {
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      callback(null, isOriginAllowed(origin));
    },
    credentials: true,
  },
  namespace: '/chat',
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(
    private chatService: ChatService,
    private jwtService: JwtService,
    private prisma: PrismaService,
  ) {}

  /**
   * Handle incoming socket connection with JWT authentication + active account check.
   */
  async handleConnection(client: Socket) {
    try {
      const token =
        client.handshake.auth?.token ||
        (client.handshake.query?.token as string);

      if (!token) {
        client.disconnect();
        return;
      }

      const secret = getJwtSecret();
      const cleanToken = String(token).replace(/^Bearer\s+/i, '');
      const payload = this.jwtService.verify(cleanToken, { secret });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, isActive: true, passwordHash: true },
      });
      if (!user || !user.isActive) {
        client.disconnect();
        return;
      }
      if (payload.pver && payload.pver !== computePasswordVersion(user.passwordHash)) {
        client.disconnect();
        return;
      }

      client.data.user = payload;
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    // Socket disconnected cleanly
  }

  /**
   * Join a specific ChatRoom channel.
   */
  @SubscribeMessage('join_room')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    const user = client.data.user;
    if (!user || !data.roomId) return { error: 'Unauthorized or missing roomId' };

    try {
      await this.chatService.verifyParticipant(data.roomId, user.sub);
      client.join(data.roomId);

      client.to(data.roomId).emit('user_joined', {
        roomId: data.roomId,
        userId: user.sub,
      });

      return { success: true, roomId: data.roomId };
    } catch (err: any) {
      return { error: err.message };
    }
  }

  /**
   * Leave a specific ChatRoom channel.
   */
  @SubscribeMessage('leave_room')
  handleLeaveRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    if (data.roomId) {
      client.leave(data.roomId);
    }
    return { success: true };
  }

  /**
   * Dispatch a real-time message with persistence and room broadcast.
   */
  @SubscribeMessage('send_message')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() dto: SendMessageDto,
  ) {
    const user = client.data.user;
    if (!user) return { error: 'Unauthorized' };

    try {
      const savedMessage = await this.chatService.saveMessage(user.sub, dto);

      // Broadcast to both participants in the room
      this.server.to(dto.roomId).emit('new_message', savedMessage);

      return { success: true, message: savedMessage };
    } catch (err: any) {
      return { error: err.message };
    }
  }

  /**
   * Broadcast real-time typing indicators.
   */
  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; isTyping: boolean },
  ) {
    const user = client.data.user;
    if (!user || !data.roomId || !client.rooms.has(data.roomId)) return;

    // Broadcast only to other room members (not back to the sender)
    client.to(data.roomId).emit('user_typing', {
      roomId: data.roomId,
      userId: user.sub,
      isTyping: data.isTyping,
    });
  }

  /**
   * Mark incoming messages as read in real-time.
   */
  @SubscribeMessage('mark_as_read')
  async handleMarkAsRead(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    const user = client.data.user;
    if (!user || !data.roomId) return;

    try {
      const result = await this.chatService.markMessagesAsRead(data.roomId, user.sub);

      this.server.to(data.roomId).emit('messages_read', {
        roomId: data.roomId,
        readerId: user.sub,
        updatedCount: result.updatedCount,
      });

      return { success: true, ...result };
    } catch (err: any) {
      return { error: err.message };
    }
  }
}
