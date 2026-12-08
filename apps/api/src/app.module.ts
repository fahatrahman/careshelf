import { Module } from '@nestjs/common';
import { CommonModule } from './common/common.module';
import { DatabaseModule } from './database/prisma.service';
import { IntegrationsModule } from './integrations/integrations.module';
import { JobsModule } from './jobs/jobs.module';
import { AdministrationModule } from './modules/administration/administration.module';
import { AuthenticationModule } from './modules/authentication/authentication.module';
import { GoogleAuthModule } from './modules/authentication/google.module';
import { ChatModule } from './modules/chat/chat.module';
import { ExchangesModule } from './modules/exchanges/exchanges.module';
import { HealthModule } from './modules/health/health.module';
import { ListingsModule } from './modules/listings/listings.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { ReportsModule } from './modules/reports/reports.module';
import { RequestsModule } from './modules/requests/requests.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { UsersModule } from './modules/users/users.module';
import { WantedModule } from './modules/wanted/wanted.module';

@Module({
  imports: [
    DatabaseModule, CommonModule, IntegrationsModule, NotificationsModule,
    HealthModule, AuthenticationModule, GoogleAuthModule, UsersModule, UploadsModule, ListingsModule, RequestsModule, ExchangesModule,
    PaymentsModule, WantedModule, ChatModule, ReviewsModule, ReportsModule, AdministrationModule, JobsModule,
  ],
})
export class AppModule {}
