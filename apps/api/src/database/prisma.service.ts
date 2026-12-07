import { Global, Injectable, Module, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient, PrismaPg } from '@careshelf/database';
import { env } from '../configuration/env';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}

/** Transaction client type used inside prisma.$transaction callbacks. */
export type Tx = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];

@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class DatabaseModule {}
