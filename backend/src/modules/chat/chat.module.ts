import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatGateway } from './chat.gateway';
import { RealtimeBroadcastService } from './realtime-broadcast.service';
import { AuthModule } from '../auth/auth.module';
import { MatchingModule } from '../matching/matching.module';

@Module({
  imports: [AuthModule, MatchingModule],
  controllers: [ChatController],
  providers: [ChatService, ChatGateway, RealtimeBroadcastService],
  exports: [ChatService, ChatGateway, RealtimeBroadcastService],
})
export class ChatModule {}
