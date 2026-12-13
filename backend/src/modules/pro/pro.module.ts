import { Module } from '@nestjs/common';
import { ProController } from './pro.controller';
import { ProService } from './pro.service';
import { MatchingModule } from '../matching/matching.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [MatchingModule, AuthModule],
  controllers: [ProController],
  providers: [ProService],
  exports: [ProService],
})
export class ProModule {}
