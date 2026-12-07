import { Body, Controller, Get, Injectable, Module, Post } from '@nestjs/common';
import { createReportSchema } from '@careshelf/contracts';
import type { ReportReason, ReportTarget } from '@careshelf/contracts';
import { Auth, AuthUser, CurrentUser } from '../../common/auth';
import { BadRequest, Conflict, Forbidden, NotFound } from '../../common/errors';
import { ZodPipe } from '../../common/zod.pipe';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

type Input = { targetType: ReportTarget; targetId: string; reason: ReportReason; details?: string };

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService, private readonly notifications: NotificationsService) {}

  private async checkTarget(user: AuthUser, t: ReportTarget, id: string) {
    const p = this.prisma;
    const found =
      t === 'LISTING' ? await p.listing.findUnique({ where: { id }, select: { ownerId: true } }).then((x) => x && { owner: x.ownerId }) :
      t === 'WANTED_POST' ? await p.wantedPost.findUnique({ where: { id }, select: { authorId: true } }).then((x) => x && { owner: x.authorId }) :
      t === 'COMMENT' ? await p.wantedComment.findUnique({ where: { id }, select: { authorId: true } }).then((x) => x && { owner: x.authorId }) :
      t === 'USER' ? await p.user.findUnique({ where: { id }, select: { id: true } }).then((x) => x && { owner: x.id }) :
      t === 'EXCHANGE' ? await p.exchange.findUnique({ where: { id }, select: { giverId: true, receiverId: true } }).then((x) => x && { owner: null, parties: [x.giverId, x.receiverId] }) :
      await p.conversation.findUnique({ where: { id }, select: { memberAId: true, memberBId: true } }).then((x) => x && { owner: null, parties: [x.memberAId, x.memberBId] });
    if (!found) throw NotFound('Reported item');
    if (found.owner === user.id) throw BadRequest('SELF_REPORT', 'You cannot report your own content');
    if ('parties' in found && found.parties && !found.parties.includes(user.id)) throw Forbidden('You can only report exchanges and chats you are part of');
  }

  async create(user: AuthUser, input: Input) {
    await this.checkTarget(user, input.targetType, input.targetId);
    const dup = await this.prisma.report.findFirst({ where: { reporterId: user.id, targetType: input.targetType, targetId: input.targetId, status: { in: ['OPEN', 'IN_REVIEW'] } } });
    if (dup) throw Conflict('ALREADY_REPORTED', 'You already reported this. An Admin will review it.');
    const report = await this.prisma.report.create({ data: { ...input, reporterId: user.id } });
    // A reported exchange is paused (no auto-completion) until an Admin resolves it.
    if (input.targetType === 'EXCHANGE') {
      const e = await this.prisma.exchange.findUnique({ where: { id: input.targetId } });
      if (e && ['AWAITING_HANDOVER', 'ON_LOAN'].includes(e.status)) {
        await this.prisma.exchange.update({ where: { id: e.id }, data: { status: 'DISPUTED' } });
        await this.notifications.notify({ userId: e.giverId === user.id ? e.receiverId : e.giverId, type: 'EXCHANGE_DISPUTED', title: 'A problem was reported on your exchange', body: 'An Admin will review it. The exchange is paused until then.', link: `/exchanges/${e.id}` });
      }
    }
    const admins = await this.prisma.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE' }, select: { id: true } });
    await this.notifications.notifyMany(admins.map((a) => ({ userId: a.id, type: 'NEW_REPORT', title: 'New report to review', body: `${input.targetType.replace('_', ' ').toLowerCase()} — ${input.reason.replace(/_/g, ' ').toLowerCase()}`, link: '/admin/reports' })));
    return { id: report.id };
  }

  mine(userId: string) {
    return this.prisma.report.findMany({ where: { reporterId: userId }, orderBy: { createdAt: 'desc' } });
  }
}

@Controller('reports')
@Auth()
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}
  @Post()
  create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(createReportSchema)) body: Input) {
    return this.reports.create(u, body);
  }
  @Get('mine')
  mine(@CurrentUser() u: AuthUser) {
    return this.reports.mine(u.id);
  }
}

@Module({ controllers: [ReportsController], providers: [ReportsService] })
export class ReportsModule {}
