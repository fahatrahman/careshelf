import { Controller, Get, Global, Module, Param, Post } from '@nestjs/common';
import { Auth, AuthUser, CurrentUser, signSocketToken } from '../../common/auth';
import { NotificationsService } from './notifications.service';
import { RealtimeGateway } from './realtime.gateway';

@Controller()
@Auth()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('notifications')
  list(@CurrentUser() u: AuthUser) {
    return this.notifications.list(u.id);
  }
  @Get('notifications/unread-count')
  async unread(@CurrentUser() u: AuthUser) {
    return { count: await this.notifications.unreadCount(u.id) };
  }
  @Post('notifications/read-all')
  async readAll(@CurrentUser() u: AuthUser) {
    await this.notifications.markAllRead(u.id);
    return { ok: true };
  }
  @Post('notifications/:id/read')
  async read(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.notifications.markRead(u.id, id);
    return { ok: true };
  }
  /** Short-lived token the browser uses to open the live connection. */
  @Get('realtime/token')
  token(@CurrentUser() u: AuthUser) {
    return { token: signSocketToken(u.id) };
  }
}

@Global()
@Module({ controllers: [NotificationsController], providers: [NotificationsService, RealtimeGateway], exports: [NotificationsService, RealtimeGateway] })
export class NotificationsModule {}
