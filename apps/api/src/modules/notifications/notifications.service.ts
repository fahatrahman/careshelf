import { Injectable } from '@nestjs/common';
import { env } from '../../configuration/env';
import { PrismaService } from '../../database/prisma.service';
import { EmailService } from '../../integrations/email/email.service';
import { RealtimeGateway } from './realtime.gateway';

export interface NotifyInput {
  userId: string;
  type: string;
  title: string;
  body: string;
  link?: string;
  /** Also send an email for important events. */
  email?: boolean;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService, private readonly realtime: RealtimeGateway, private readonly email: EmailService) {}

  async notify(n: NotifyInput) {
    const created = await this.prisma.notification.create({
      data: { userId: n.userId, type: n.type, title: n.title, body: n.body, link: n.link },
    });
    this.realtime.toUser(n.userId, 'notification', created);
    if (n.email) {
      const user = await this.prisma.user.findUnique({ where: { id: n.userId }, select: { email: true } });
      if (user) void this.email.send(user.email, n.title, n.body, n.link ? { label: 'Open CareShelf', url: `${env.WEB_URL}${n.link}` } : undefined);
    }
    return created;
  }

  notifyMany(list: NotifyInput[]) {
    return Promise.all(list.map((n) => this.notify(n)));
  }

  list(userId: string) {
    return this.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 });
  }
  unreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }
  markRead(userId: string, id: string) {
    return this.prisma.notification.updateMany({ where: { id, userId }, data: { readAt: new Date() } });
  }
  markAllRead(userId: string) {
    return this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
  }
}
