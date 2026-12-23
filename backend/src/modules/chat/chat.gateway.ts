import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Optional } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ChatService, SavedMessageDispatch } from './chat.service';
import { RealtimeBroadcastService } from './realtime-broadcast.service';
import { SendMessageDto } from './dto/send-message.dto';
import { PrismaService } from '../../database/prisma.service';
import { computePasswordVersion, getJwtSecret, isOriginAllowed } from '../../common/utils/env.util';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    @Optional() private realtimeBroadcast?: RealtimeBroadcastService,
  ) {}

  private async authenticateSocket(client: Socket): Promise<any | null> {
    if (client.data.user) return client.data.user;
    if (client.data.authPromise) {
      return await client.data.authPromise;
    }

    const promise = (async () => {
      try {
        const token =
          client.handshake.auth?.token ||
          (client.handshake.query?.token as string);

        if (!token) {
          client.disconnect();
          return null;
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
          return null;
        }
        if (payload.pver && payload.pver !== computePasswordVersion(user.passwordHash)) {
          client.disconnect();
          return null;
        }

        client.data.user = payload;
        client.join(`user:${payload.sub}`);
        return payload;
      } catch {
        client.disconnect();
        return null;
      }
    })();

    client.data.authPromise = promise;
    return await promise;
  }

  /**
   * Handle incoming socket connection with JWT authentication + active account check.
   * Joins a personal user channel `user:<id>` so live inbox and badge events arrive
   * even when the user is not inside a specific chat room.
   */
  async handleConnection(client: Socket) {
    await this.authenticateSocket(client);
  }

  handleDisconnect(_client: Socket) {
    // Socket disconnected cleanly
  }

  private async broadcastSignal(
    roomId: string,
    customerUserId: string,
    proUserId: string,
    type: 'message' | 'room_state' | 'read',
    includeCustomer = true,
  ) {
    if (!this.realtimeBroadcast?.isEnabled()) return;
    const topics = [
      this.realtimeBroadcast.getRoomTopic(roomId),
      this.realtimeBroadcast.getUserTopic(proUserId),
    ];
    if (includeCustomer) {
      topics.push(this.realtimeBroadcast.getUserTopic(customerUserId));
    }
    await this.realtimeBroadcast.broadcastSignals(topics, type);
  }

  /**
   * Emit role-safe message payloads directly to each participant's personal channel
   * so unaccepted customer PII never leaks over a shared room broadcast.
   * Also dispatches a signal-only Supabase Realtime Broadcast for serverless deployments.
   */
  async emitNewMessage(dispatch: SavedMessageDispatch) {
    if (this.server) {
      this.server.to(`user:${dispatch.customerUserId}`).emit('new_message', dispatch.customerMessage);
      this.server.to(`user:${dispatch.proUserId}`).emit('new_message', dispatch.proMessage);
    }
    await Promise.all([
      this.broadcastSignal(dispatch.roomId, dispatch.customerUserId, dispatch.proUserId, 'message', true),
      this.notifyRoomStateChange(dispatch.roomId),
    ]);
  }

  /**
   * Emit read receipts to the room and refresh unread counts on participant channels.
   */
  async emitRoomRead(roomId: string, readerId: string, updatedCount: number) {
    if (this.server) {
      this.server.to(roomId).emit('messages_read', {
        roomId,
        readerId,
        updatedCount,
      });
    }
    if (updatedCount > 0) {
      const data = await this.chatService.getRoomParticipantsAndSummaries(roomId).catch(() => null);
      if (data) {
        await this.broadcastSignal(
          roomId,
          data.customerUserId,
          data.proUserId,
          'read',
          data.messagesCount > 0,
        );
      }
    }
    await this.notifyRoomStateChange(roomId);
  }

  /**
   * Broadcast role-safe room summaries (status changes, offers, accept/decline locks,
   * unread count updates) to both participants' personal channels.
   */
  async notifyRoomStateChange(roomId: string) {
    if (!UUID_REGEX.test(roomId)) return;
    try {
      const data = await this.chatService.getRoomParticipantsAndSummaries(roomId);
      if (!data) return;

      // Never push empty 0-message draft rooms to customers.
      if (this.server) {
        if (data.messagesCount > 0) {
          this.server.to(`user:${data.customerUserId}`).emit('room_updated', data.customerRoom);
        }
        this.server.to(`user:${data.proUserId}`).emit('room_updated', data.proRoom);
      }

      await this.broadcastSignal(
        roomId,
        data.customerUserId,
        data.proUserId,
        'room_state',
        data.messagesCount > 0,
      );
    } catch {
      // Non-fatal real-time notification failure
    }
  }

  /**
   * Join a specific ChatRoom channel.
   */
  @SubscribeMessage('join_room')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    const user = await this.authenticateSocket(client);
    if (!user || !data?.roomId || !UUID_REGEX.test(data.roomId)) {
      return { error: 'Unauthorized or invalid roomId' };
    }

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
    if (data?.roomId) {
      client.leave(data.roomId);
    }
    return { success: true };
  }

  /**
   * Dispatch a real-time message with persistence, privacy masking, and ack callback.
   */
  @SubscribeMessage('send_message')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() dto: SendMessageDto,
  ) {
    const user = await this.authenticateSocket(client);
    if (!user) return { error: 'Unauthorized' };
    if (!dto?.roomId || !UUID_REGEX.test(dto.roomId)) {
      return { error: 'Invalid roomId' };
    }

    try {
      const dispatch = await this.chatService.saveMessageWithDispatch(user.sub, dto);
      await this.emitNewMessage(dispatch);
      return { success: true, message: dispatch.message };
    } catch (err: any) {
      return { error: err.message };
    }
  }

  /**
   * Broadcast real-time typing indicators.
   */
  @SubscribeMessage('typing')
  async handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; isTyping: boolean },
  ) {
    const user = await this.authenticateSocket(client);
    if (!user || !data?.roomId || !UUID_REGEX.test(data.roomId) || !client.rooms.has(data.roomId)) {
      return;
    }

    client.to(data.roomId).emit('user_typing', {
      roomId: data.roomId,
      userId: user.sub,
      isTyping: Boolean(data.isTyping),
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
    const user = await this.authenticateSocket(client);
    if (!user || !data?.roomId || !UUID_REGEX.test(data.roomId)) return;

    try {
      const result = await this.chatService.markMessagesAsRead(data.roomId, user.sub);
      await this.emitRoomRead(data.roomId, user.sub, result.updatedCount);
      return { success: true, updatedCount: result.updatedCount };
    } catch (err: any) {
      return { error: err.message };
    }
  }
}
