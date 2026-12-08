import { Controller, Get, Module } from '@nestjs/common';
import { cloudinaryEnabled, emailProvider, googleEnabled, sslcommerzEnabled } from '../../configuration/env';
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
      services: { database: 'up', email: emailProvider === 'none' ? 'demo-links' : emailProvider, images: cloudinaryEnabled ? 'cloudinary' : 'local-disk', payments: sslcommerzEnabled ? 'sslcommerz-sandbox' : 'mock', googleSignIn: googleEnabled ? 'on' : 'off' },
    };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
