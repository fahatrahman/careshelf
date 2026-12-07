import { Body, Controller, Get, Injectable, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { adminUsersQuerySchema, moderationSchema, resolveReportSchema } from '@careshelf/contracts';
import { z } from 'zod';
import { Auth, AuthUser, CurrentUser } from '../../common/auth';
import { AuditService } from '../../common/audit.service';
import { BadRequest, Conflict, NotFound } from '../../common/errors';
import { days, ago } from '../../common/time';
import { ZodPipe } from '../../common/zod.pipe';
import { PrismaService } from '../../database/prisma.service';
import { ExchangesModule, ExchangesService } from '../exchanges/exchanges.module';
import { NotificationsService } from '../notifications/notifications.service';
import { QueueService } from '../requests/queue.service';
import { RequestsModule } from '../requests/requests.module';
import { listingCardSelect, toCard } from '../listings/listings.module';

const page = z.object({ page: z.coerce.number().int().min(1).default(1), q: z.string().trim().max(100).optional(), status: z.string().optional() });
const PAGE = 20;

/** Every moderation and sensitive admin action writes an audit record. */
@Injectable()
export class AdministrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly exchanges: ExchangesService,
    private readonly queue: QueueService,
  ) {}

  async stats() {
    const p = this.prisma;
    const since = ago(days(7));
    const [members, suspended, newMembers, listings, hiddenListings, activeExchanges, completed, openReports, wanted, payments, paidSum] = await Promise.all([
      p.user.count(), p.user.count({ where: { status: 'SUSPENDED' } }), p.user.count({ where: { createdAt: { gt: since } } }),
      p.listing.count({ where: { status: { not: 'REMOVED' } } }), p.listing.count({ where: { hiddenAt: { not: null } } }),
      p.exchange.count({ where: { status: { in: ['AWAITING_HANDOVER', 'ON_LOAN', 'DISPUTED'] } } }), p.exchange.count({ where: { status: 'COMPLETED' } }),
      p.report.count({ where: { status: { in: ['OPEN', 'IN_REVIEW'] } } }), p.wantedPost.count({ where: { status: 'ACTIVE' } }),
      p.payment.count({ where: { status: 'PAID' } }), p.payment.aggregate({ where: { status: 'PAID' }, _sum: { amount: true } }),
    ]);
    const byType = await p.listing.groupBy({ by: ['type'], where: { status: { not: 'REMOVED' } }, _count: true });
    const byArea = await p.listing.groupBy({ by: ['area'], where: { status: { not: 'REMOVED' } }, _count: true });
    const recent = await p.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 8, include: { actor: { select: { name: true } } } });
    // Exchanges completed per day for the last 14 days.
    const rows = await p.exchange.findMany({ where: { completedAt: { gt: ago(days(14)) } }, select: { completedAt: true } });
    const series = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.now() - (13 - i) * 86400000);
      const key = d.toISOString().slice(0, 10);
      return { date: key, completed: rows.filter((r) => r.completedAt!.toISOString().slice(0, 10) === key).length };
    });
    return {
      members, suspended, newMembers, listings, hiddenListings, activeExchanges, completed, openReports, wanted,
      payments, paidVolume: paidSum._sum.amount ?? 0,
      byType: byType.map((b) => ({ type: b.type, count: b._count })),
      byArea: byArea.map((b) => ({ area: b.area, count: b._count })),
      series, recent,
    };
  }

  async users(q: z.infer<typeof adminUsersQuerySchema>) {
    const where = {
      ...(q.status && { status: q.status }),
      ...(q.q && { OR: [{ name: { contains: q.q, mode: 'insensitive' as const } }, { email: { contains: q.q, mode: 'insensitive' as const } }] }),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * PAGE, take: PAGE,
        select: { id: true, name: true, email: true, area: true, role: true, status: true, emailVerifiedAt: true, createdAt: true, suspendedReason: true, _count: { select: { listings: true, reports: true } } },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: PAGE };
  }

  async setUserStatus(admin: AuthUser, id: string, suspend: boolean, reason?: string) {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u) throw NotFound('Member');
    if (u.id === admin.id) throw BadRequest('SELF_ACTION', 'You cannot suspend your own account');
    if (u.status === 'DELETED') throw BadRequest('ACCOUNT_DELETED', 'This account was deleted by its owner');
    if (u.role === 'ADMIN' && suspend) throw BadRequest('ADMIN_TARGET', 'Admins cannot be suspended here');
    const offered = suspend ? await this.prisma.itemRequest.findMany({ where: { requesterId: id, status: 'OFFERED' }, select: { listingId: true } }) : [];
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { status: suspend ? 'SUSPENDED' : 'ACTIVE', suspendedReason: suspend ? reason : null } });
      if (suspend) {
        await tx.session.deleteMany({ where: { userId: id } });
        // Their queue places are released so others are not blocked.
        await tx.itemRequest.updateMany({ where: { requesterId: id, status: { in: ['QUEUED', 'OFFERED'] } }, data: { status: 'CANCELLED', closedAt: new Date() } });
      }
      await this.audit.record(admin.id, suspend ? 'USER_SUSPENDED' : 'USER_REACTIVATED', 'USER', id, { reason }, tx);
    });
    if (suspend) {
      for (const o of offered) await this.queue.run(o.listingId, async (tx, notes) => { notes.push(...(await this.queue.advance(tx, o.listingId))); });
    } else {
      await this.notifications.notify({ userId: id, type: 'ACCOUNT_REACTIVATED', title: 'Your account is active again', body: 'Welcome back to CareShelf.', link: '/dashboard', email: true });
    }
    return { ok: true };
  }

  async listings(q: z.infer<typeof page>) {
    const where = {
      ...(q.status === 'HIDDEN' ? { hiddenAt: { not: null } } : q.status ? { status: q.status as any } : {}),
      ...(q.q && { title: { contains: q.q, mode: 'insensitive' as const } }),
    };
    const [items, total] = await Promise.all([
      this.prisma.listing.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * PAGE, take: PAGE, select: { ...listingCardSelect, hiddenReason: true } }),
      this.prisma.listing.count({ where }),
    ]);
    return { items: items.map((l) => ({ ...toCard(l), hiddenReason: l.hiddenReason })), total, page: q.page, pageSize: PAGE };
  }

  async hideListing(admin: AuthUser, id: string, hide: boolean, reason?: string) {
    const l = await this.prisma.listing.findUnique({ where: { id } });
    if (!l) throw NotFound('Item');
    await this.queue.run(id, async (tx, notes) => {
      await tx.listing.update({ where: { id }, data: hide ? { hiddenAt: new Date(), hiddenReason: reason } : { hiddenAt: null, hiddenReason: null } });
      await this.audit.record(admin.id, hide ? 'LISTING_HIDDEN' : 'LISTING_RESTORED', 'LISTING', id, { reason, title: l.title }, tx);
      notes.push({
        userId: l.ownerId, type: hide ? 'LISTING_HIDDEN' : 'LISTING_RESTORED',
        title: hide ? `"${l.title}" was hidden by an Admin` : `"${l.title}" is visible again`,
        body: hide ? `Reason: ${reason}` : 'An Admin restored your item.', link: '/listings', email: hide,
      });
      if (!hide) notes.push(...(await this.queue.advance(tx, id)));
    });
    return { ok: true };
  }

  async wanted(q: z.infer<typeof page>) {
    const where = {
      ...(q.status === 'HIDDEN' ? { hiddenAt: { not: null } } : q.status ? { status: q.status as any } : {}),
      ...(q.q && { title: { contains: q.q, mode: 'insensitive' as const } }),
    };
    const [items, total] = await Promise.all([
      this.prisma.wantedPost.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * PAGE, take: PAGE,
        include: { author: { select: { id: true, name: true } }, comments: { orderBy: { createdAt: 'desc' }, include: { author: { select: { id: true, name: true } } } } },
      }),
      this.prisma.wantedPost.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: PAGE };
  }

  async hideWanted(admin: AuthUser, id: string, hide: boolean, reason?: string) {
    const p = await this.prisma.wantedPost.findUnique({ where: { id } });
    if (!p) throw NotFound('Wanted post');
    await this.prisma.$transaction(async (tx) => {
      await tx.wantedPost.update({ where: { id }, data: hide ? { hiddenAt: new Date(), hiddenReason: reason } : { hiddenAt: null, hiddenReason: null } });
      await this.audit.record(admin.id, hide ? 'WANTED_HIDDEN' : 'WANTED_RESTORED', 'WANTED_POST', id, { reason, title: p.title }, tx);
    });
    await this.notifications.notify({ userId: p.authorId, type: 'WANTED_MODERATED', title: hide ? `Your wanted post "${p.title}" was hidden` : `"${p.title}" is visible again`, body: hide ? `Reason: ${reason}` : 'An Admin restored your post.', link: `/wanted/${id}` });
    return { ok: true };
  }

  async hideComment(admin: AuthUser, id: string, hide: boolean, reason?: string) {
    const c = await this.prisma.wantedComment.findUnique({ where: { id } });
    if (!c) throw NotFound('Comment');
    await this.prisma.$transaction(async (tx) => {
      await tx.wantedComment.update({ where: { id }, data: hide ? { hiddenAt: new Date(), hiddenReason: reason } : { hiddenAt: null, hiddenReason: null } });
      await this.audit.record(admin.id, hide ? 'COMMENT_HIDDEN' : 'COMMENT_RESTORED', 'COMMENT', id, { reason, body: c.body.slice(0, 200) }, tx);
    });
    return { ok: true };
  }

  async reports(q: z.infer<typeof page>) {
    const where = q.status ? { status: q.status as any } : {};
    const [items, total] = await Promise.all([
      this.prisma.report.findMany({
        where, orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], skip: (q.page - 1) * PAGE, take: PAGE,
        include: { reporter: { select: { id: true, name: true } }, handledBy: { select: { name: true } } },
      }),
      this.prisma.report.count({ where }),
    ]);
    // Attach a short description of each target.
    const withTargets = await Promise.all(items.map(async (r) => ({ ...r, target: await this.describeTarget(r.targetType, r.targetId) })));
    return { items: withTargets, total, page: q.page, pageSize: PAGE };
  }

  private async describeTarget(type: string, id: string) {
    const p = this.prisma;
    switch (type) {
      case 'LISTING': { const l = await p.listing.findUnique({ where: { id }, select: { title: true, hiddenAt: true, ownerId: true } }); return l && { label: l.title, link: `/items/${id}`, hidden: !!l.hiddenAt, ownerId: l.ownerId }; }
      case 'WANTED_POST': { const w = await p.wantedPost.findUnique({ where: { id }, select: { title: true, hiddenAt: true, authorId: true } }); return w && { label: w.title, link: `/wanted/${id}`, hidden: !!w.hiddenAt, ownerId: w.authorId }; }
      case 'COMMENT': { const c = await p.wantedComment.findUnique({ where: { id }, select: { body: true, postId: true, hiddenAt: true, authorId: true } }); return c && { label: c.body.slice(0, 80), link: `/wanted/${c.postId}`, hidden: !!c.hiddenAt, ownerId: c.authorId }; }
      case 'USER': { const u = await p.user.findUnique({ where: { id }, select: { name: true, status: true } }); return u && { label: u.name, link: `/members/${id}`, hidden: u.status === 'SUSPENDED', ownerId: id }; }
      case 'EXCHANGE': { const e = await p.exchange.findUnique({ where: { id }, select: { status: true, listing: { select: { title: true } } } }); return e && { label: `${e.listing.title} (${e.status.toLowerCase().replace('_', ' ')})`, link: `/exchanges/${id}`, status: e.status }; }
      case 'CONVERSATION': return { label: 'Private conversation', link: null };
      default: return null;
    }
  }

  async updateReport(admin: AuthUser, id: string, input: z.infer<typeof resolveReportSchema>) {
    const r = await this.prisma.report.findUnique({ where: { id } });
    if (!r) throw NotFound('Report');
    if (['RESOLVED', 'DISMISSED'].includes(r.status)) throw Conflict('REPORT_CLOSED', 'This report is already closed');
    await this.prisma.$transaction(async (tx) => {
      await tx.report.update({ where: { id }, data: { status: input.status, resolution: input.resolution, handledById: admin.id } });
      await this.audit.record(admin.id, `REPORT_${input.status}`, 'REPORT', id, { resolution: input.resolution }, tx);
    });
    if (input.status !== 'IN_REVIEW')
      await this.notifications.notify({ userId: r.reporterId, type: 'REPORT_UPDATED', title: `Your report was ${input.status.toLowerCase()}`, body: input.resolution || 'Thank you for helping keep CareShelf safe.', link: '/dashboard' });
    return { ok: true };
  }

  /** Investigation access: an Admin may read a conversation only through a report about it, and the access is audited. */
  async reportConversation(admin: AuthUser, reportId: string) {
    const r = await this.prisma.report.findUnique({ where: { id: reportId } });
    if (!r) throw NotFound('Report');
    let conversationIds: string[] = [];
    if (r.targetType === 'CONVERSATION') conversationIds = [r.targetId];
    else if (r.targetType === 'EXCHANGE') {
      const e = await this.prisma.exchange.findUnique({ where: { id: r.targetId } });
      if (e) {
        const [a, b] = [e.giverId, e.receiverId].sort();
        conversationIds = (await this.prisma.conversation.findMany({ where: { listingId: e.listingId, memberAId: a, memberBId: b }, select: { id: true } })).map((c) => c.id);
      }
    } else throw BadRequest('NO_CONVERSATION', 'This report is not about a conversation or exchange');
    await this.audit.record(admin.id, 'CONVERSATION_VIEWED', 'REPORT', reportId, { conversationIds });
    return this.prisma.conversation.findMany({
      where: { id: { in: conversationIds } },
      include: {
        memberA: { select: { id: true, name: true } }, memberB: { select: { id: true, name: true } },
        messages: { orderBy: { createdAt: 'asc' }, take: 300, include: { sender: { select: { name: true } } } },
      },
    });
  }

  async resolveExchange(admin: AuthUser, id: string, outcome: 'COMPLETE' | 'CANCEL', note?: string) {
    await this.exchanges.adminResolve(id, outcome);
    await this.audit.record(admin.id, `EXCHANGE_${outcome === 'COMPLETE' ? 'COMPLETED' : 'CANCELLED'}_BY_ADMIN`, 'EXCHANGE', id, { note });
    return { ok: true };
  }

  async payments(q: z.infer<typeof page>) {
    const where = q.status ? { status: q.status as any } : {};
    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * PAGE, take: PAGE,
        include: { listing: { select: { id: true, title: true } }, buyer: { select: { name: true } }, seller: { select: { name: true } } },
      }),
      this.prisma.payment.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: PAGE };
  }

  async auditLog(q: z.infer<typeof page>) {
    const where = q.q ? { action: { contains: q.q.toUpperCase() } } : {};
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * 50, take: 50, include: { actor: { select: { name: true, email: true } } } }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: 50 };
  }
}

const reasonOpt = z.object({ reason: z.string().trim().max(500).optional() });

@Controller('admin')
@Auth('admin')
export class AdministrationController {
  constructor(private readonly admin: AdministrationService) {}

  @Get('stats') stats() { return this.admin.stats(); }

  @Get('users') users(@Query(new ZodPipe(adminUsersQuerySchema)) q: z.infer<typeof adminUsersQuerySchema>) { return this.admin.users(q); }
  @Post('users/:id/suspend') suspend(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body(new ZodPipe(moderationSchema)) b: { reason: string }) { return this.admin.setUserStatus(a, id, true, b.reason); }
  @Post('users/:id/reactivate') reactivate(@CurrentUser() a: AuthUser, @Param('id') id: string) { return this.admin.setUserStatus(a, id, false); }

  @Get('listings') listings(@Query(new ZodPipe(page)) q: z.infer<typeof page>) { return this.admin.listings(q); }
  @Post('listings/:id/hide') hideListing(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body(new ZodPipe(moderationSchema)) b: { reason: string }) { return this.admin.hideListing(a, id, true, b.reason); }
  @Post('listings/:id/restore') restoreListing(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body(new ZodPipe(reasonOpt)) b: { reason?: string }) { return this.admin.hideListing(a, id, false, b.reason); }

  @Get('wanted') wanted(@Query(new ZodPipe(page)) q: z.infer<typeof page>) { return this.admin.wanted(q); }
  @Post('wanted/:id/hide') hideWanted(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body(new ZodPipe(moderationSchema)) b: { reason: string }) { return this.admin.hideWanted(a, id, true, b.reason); }
  @Post('wanted/:id/restore') restoreWanted(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body(new ZodPipe(reasonOpt)) b: { reason?: string }) { return this.admin.hideWanted(a, id, false, b.reason); }
  @Post('comments/:id/hide') hideComment(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body(new ZodPipe(moderationSchema)) b: { reason: string }) { return this.admin.hideComment(a, id, true, b.reason); }
  @Post('comments/:id/restore') restoreComment(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body(new ZodPipe(reasonOpt)) b: { reason?: string }) { return this.admin.hideComment(a, id, false, b.reason); }

  @Get('reports') reports(@Query(new ZodPipe(page)) q: z.infer<typeof page>) { return this.admin.reports(q); }
  @Patch('reports/:id') updateReport(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body(new ZodPipe(resolveReportSchema)) b: z.infer<typeof resolveReportSchema>) { return this.admin.updateReport(a, id, b); }
  @Get('reports/:id/conversation') conversation(@CurrentUser() a: AuthUser, @Param('id') id: string) { return this.admin.reportConversation(a, id); }
  @Post('exchanges/:id/resolve') resolve(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body(new ZodPipe(z.object({ outcome: z.enum(['COMPLETE', 'CANCEL']), note: z.string().max(500).optional() }))) b: { outcome: 'COMPLETE' | 'CANCEL'; note?: string }) { return this.admin.resolveExchange(a, id, b.outcome, b.note); }

  @Get('payments') payments(@Query(new ZodPipe(page)) q: z.infer<typeof page>) { return this.admin.payments(q); }
  @Get('audit-log') audit(@Query(new ZodPipe(page)) q: z.infer<typeof page>) { return this.admin.auditLog(q); }
}

@Module({ imports: [ExchangesModule, RequestsModule], controllers: [AdministrationController], providers: [AdministrationService] })
export class AdministrationModule {}
