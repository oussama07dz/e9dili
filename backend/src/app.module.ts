import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { GeoModule } from './modules/geo/geo.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { AuthModule } from './modules/auth/auth.module';
import { RequestsModule } from './modules/requests/requests.module';
import { MatchingModule } from './modules/matching/matching.module';
import { ProModule } from './modules/pro/pro.module';
import { QuotesModule } from './modules/quotes/quotes.module';
import { BillingModule } from './modules/billing/billing.module';
import { ChatModule } from './modules/chat/chat.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { KycModule } from './modules/kyc/kyc.module';
import { AdminModule } from './modules/admin/admin.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { NotificationsModule } from './modules/notifications/notifications.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    DatabaseModule,
    GeoModule,
    CatalogModule,
    AuthModule,
    RequestsModule,
    MatchingModule,
    ProModule,
    QuotesModule,
    BillingModule,
    ChatModule,
    UploadsModule,
    KycModule,
    AdminModule,
    ReviewsModule,
    NotificationsModule,
  ],
})
export class AppModule {}
