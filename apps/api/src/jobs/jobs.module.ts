import { Injectable, Logger, Module, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { ChatModule, ChatService } from '../modules/chat/chat.module';
import { ExchangesModule, ExchangesService } from '../modules/exchanges/exchanges.module';
import { QueueService } from '../modules/requests/queue.service';
import { RequestsModule } from '../modules/requests/requests.module';
import { WantedModule, WantedService } from '../modules/wanted/wanted.module';

/**
 * Lightweight scheduled work inside the API process (no paid worker).
 * Every task is idempotent and also safe after the free server wakes from sleep.
 */
@Injectable()
export class JobsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('Jobs');
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly exchanges: ExchangesService,
    private readonly wanted: WantedService,
    private readonly chat: ChatService,
  ) {}

  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test') return;
    setTimeout(() => this.tick(), 5000);
    this.timer = setInterval(() => this.tick(), 60_000);
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const expired = await this.queue.expireDueOffers();
      const ex = await this.exchanges.runMaintenance();
      const wanted = await this.wanted.expireInactive();
      const purged = await this.chat.purgeOld();
      await this.prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
      if (expired || ex.autoCompleted || ex.reminders || ex.overdue || wanted || purged)
        this.logger.log(`offers expired=${expired} auto-completed=${ex.autoCompleted} reminders=${ex.reminders} overdue=${ex.overdue} wanted expired=${wanted} chats purged=${purged}`);
    } catch (e: any) {
      this.logger.error(`Job tick failed: ${e.message}`);
    } finally {
      this.running = false;
    }
  }
}

@Module({ imports: [RequestsModule, ExchangesModule, WantedModule, ChatModule], providers: [JobsService] })
export class JobsModule {}
