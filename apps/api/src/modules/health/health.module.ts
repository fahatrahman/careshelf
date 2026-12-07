import { Controller, Get, Module } from '@nestjs/common';
import { cloudinaryEnabled, emailEnabled, sslcommerzEnabled } from '../../configuration/env';
import { PrismaService } from '../../database/prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}
  @Get()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return {
      status: 'ok',
      time: new Date().toISOString(),
      services: { database: 'up', email: emailEnabled ? 'resend' : 'demo-links', images: cloudinaryEnabled ? 'cloudinary' : 'local-disk', payments: sslcommerzEnabled ? 'sslcommerz-sandbox' : 'mock' },
    };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
