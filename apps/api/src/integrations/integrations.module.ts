import { Global, Module } from '@nestjs/common';
import { EmailService } from './email/email.service';
import { ImageStorageService } from './images/image-storage.service';
import { PaymentGatewayService } from './payment-gateway/payment-gateway.service';

@Global()
@Module({ providers: [EmailService, ImageStorageService, PaymentGatewayService], exports: [EmailService, ImageStorageService, PaymentGatewayService] })
export class IntegrationsModule {}
