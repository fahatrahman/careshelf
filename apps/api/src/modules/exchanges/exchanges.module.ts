import { Controller, Get, Injectable, Logger, Module, Param, Post } from '@nestjs/common';
import { HANDOVER_AUTO_COMPLETE_DAYS } from '@careshelf/contracts';
import { Auth, AuthUser, CurrentUser } from '../../common/auth';
import { Conflict, Forbidden, NotFound } from '../../common/errors';
import { ago, days, fromNow, hours } from '../../common/time';
import { PrismaService, Tx } from '../../database/prisma.service';
import { NotificationsService, NotifyInput } from '../notifications/notifications.service';
import { QueueService } from '../requests/queue.service';
import { RequestsModule } from '../requests/requests.module';

const LIVE = ['AWAITING_HANDOVER', 'ON_LOAN', 'DISPUTED'] as const;
const party = { select: { id: true, name: true, email: true, phone: true, area: true, avatarUrl: true } };

/**
 * Handover and returns are confirmed by BOTH people (product decision, 7 Dec 2026).
 * If only one side confirms, the step completes automatically after 3 days unless a problem is reported.
 */
@Injectable()
export class ExchangesService {
  private readonly logger = new Logger('Exchanges');
  constructor(private readonly prisma: PrismaService, private readonly queue: QueueService, private readonly notifications: NotificationsService) {}

  async mine(userId: string) {
    const rows = await this.prisma.exchange.findMany({
      where: { OR: [{ giverId: userId }, { receiverId: userId }] },
      orderBy: { updatedAt: 'desc' },
      include: {
        listing: { select: { id: true, title: true, type: true, images: { take: 1, orderBy: { position: 'asc' }, select: { url: true } } } },
        giver: { select: { id: true, name: true, avatarUrl: true } },
        receiver: { select: { id: true, name: true, avatarUrl: true } },
        loan: true,
      },
    });
    return rows.map((e) => ({
      ...e,
      role: e.giverId === userId ? 'GIVER' : 'RECEIVER',
      overdue: e.status === 'ON_LOAN' && !!e.loan && e.loan.dueAt < new Date(),
      listing: { ...e.listing, imageUrl: e.listing.images[0]?.url ?? null, images: undefined },
    }));
  }

  async detail(user: AuthUser, id: string) {
    const e = await this.prisma.exchange.findUnique({
      where: { id },
      include: {
        listing: { select: { id: true, title: true, type: true, price: true, returnTerms: true, images: { take: 1, orderBy: { position: 'asc' }, select: { url: true } } } },
        giver: party,
        receiver: party,
        loan: true,
        request: { select: { borrowDays: true, message: true } },
        reviews: { select: { authorId: true, rating: true, comment: true, createdAt: true } },
      },
    });
    if (!e) throw NotFound('Exchange');
    const isParticipant = e.giverId === user.id || e.receiverId === user.id;
    if (!isParticipant && user.role !== 'ADMIN') throw Forbidden('Only the two people in this exchange can see it');
    const payment = await this.prisma.payment.findFirst({ where: { requestId: e.requestId, status: 'PAID' } });
    return {
      ...e,
      role: e.giverId === user.id ? 'GIVER' : e.receiverId === user.id ? 'RECEIVER' : 'ADMIN',
      overdue: e.status === 'ON_LOAN' && !!e.loan && e.loan.dueAt < new Date(),
      autoCompleteDays: HANDOVER_AUTO_COMPLETE_DAYS,
      myReview: e.reviews.find((r) => r.authorId === user.id) ?? null,
      payment: payment ? { tranId: payment.tranId, amount: payment.amount, paidAt: payment.paidAt } : null,
      listing: { ...e.listing, imageUrl: e.listing.images[0]?.url ?? null, images: undefined },
    };
  }

  private async load(tx: Tx, id: string) {
    const e = await tx.exchange.findUnique({ where: { id }, include: { listing: true, loan: true, request: true, giver: { select: { name: true } }, receiver: { select: { name: true } } } });
    if (!e) throw NotFound('Exchange');
    return e;
  }

  /** Marks "handed over" (giver) or "received" (receiver). */
  async handover(user: AuthUser, id: string) {
    const head = await this.prisma.exchange.findUnique({ where: { id }, select: { listingId: true } });
    if (!head) throw NotFound('Exchange');
    return this.queue.run(head.listingId, async (tx, notes) => {
      const e = await this.load(tx, id);
      const isGiver = e.giverId === user.id;
      if (!isGiver && e.receiverId !== user.id) throw Forbidden();
      if (e.status !== 'AWAITING_HANDOVER') throw Conflict('NOT_AWAITING_HANDOVER', 'This exchange is not waiting for a handover');
      if ((isGiver && e.giverHandoverAt) || (!isGiver && e.receiverHandoverAt)) throw Conflict('ALREADY_CONFIRMED', 'You already confirmed this step');
      const updated = await tx.exchange.update({ where: { id }, data: isGiver ? { giverHandoverAt: new Date() } : { receiverHandoverAt: new Date() } });
      if (updated.giverHandoverAt && updated.receiverHandoverAt) {
        notes.push(...(await this.finishHandover(tx, e)));
      } else {
        notes.push({
          userId: isGiver ? e.receiverId : e.giverId,
          type: 'HANDOVER_PENDING',
          title: isGiver ? `${user.name} marked "${e.listing.title}" as handed over` : `${user.name} confirmed receiving "${e.listing.title}"`,
          body: `Please confirm on your side. It completes automatically in ${HANDOVER_AUTO_COMPLETE_DAYS} days unless you report a problem.`,
          link: `/exchanges/${id}`,
          email: true,
        });
      }
      return { ok: true };
    });
  }

  /** Both sides confirmed the handover: complete (Free/Paid) or start the loan (Borrow). */
  private async finishHandover(tx: Tx, e: Awaited<ReturnType<ExchangesService['load']>>): Promise<NotifyInput[]> {
    const notes: NotifyInput[] = [];
    if (e.type === 'BORROW') {
      const borrowDays = e.request.borrowDays ?? e.listing.maxBorrowDays ?? 7;
      const loan = await tx.loan.create({ data: { exchangeId: e.id, startedAt: new Date(), dueAt: fromNow(days(borrowDays)) } });
      await tx.exchange.update({ where: { id: e.id }, data: { status: 'ON_LOAN' } });
      await tx.listing.update({ where: { id: e.listingId }, data: { status: 'ON_LOAN' } });
      for (const uid of [e.giverId, e.receiverId])
        notes.push({
          userId: uid,
          type: 'LOAN_STARTED',
          title: `Loan started: "${e.listing.title}"`,
          body: `Due back on ${loan.dueAt.toDateString()}.`,
          link: `/exchanges/${e.id}`,
        });
      return notes;
    }
    await tx.exchange.update({ where: { id: e.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
    await tx.itemRequest.update({ where: { id: e.requestId }, data: { status: 'COMPLETED', closedAt: new Date() } });
    await tx.listing.update({ where: { id: e.listingId }, data: { status: 'COMPLETED' } });
    const others = await tx.itemRequest.findMany({ where: { listingId: e.listingId, status: 'QUEUED' }, select: { id: true, requesterId: true } });
    await tx.itemRequest.updateMany({ where: { listingId: e.listingId, status: 'QUEUED' }, data: { status: 'DECLINED', closedAt: new Date() } });
    for (const o of others)
      notes.push({ userId: o.requesterId, type: 'ITEM_GONE', title: `"${e.listing.title}" is no longer available`, body: 'The item went to another member. Thanks for your patience!', link: '/free' });
    for (const uid of [e.giverId, e.receiverId])
      notes.push({ userId: uid, type: 'EXCHANGE_COMPLETED', title: `Completed: "${e.listing.title}"`, body: 'Exchange complete. Leave a review to help the community.', link: `/exchanges/${e.id}` });
    return notes;
  }

  /** Both confirm the borrowed item came back. */
  async confirmReturn(user: AuthUser, id: string) {
    const head = await this.prisma.exchange.findUnique({ where: { id }, select: { listingId: true } });
    if (!head) throw NotFound('Exchange');
    return this.queue.run(head.listingId, async (tx, notes) => {
      const e = await this.load(tx, id);
      const isGiver = e.giverId === user.id;
      if (!isGiver && e.receiverId !== user.id) throw Forbidden();
      if (e.status !== 'ON_LOAN' || !e.loan) throw Conflict('NOT_ON_LOAN', 'This item is not on loan');
      if ((isGiver && e.loan.giverReturnAt) || (!isGiver && e.loan.receiverReturnAt)) throw Conflict('ALREADY_CONFIRMED', 'You already confirmed the return');
      const loan = await tx.loan.update({ where: { id: e.loan.id }, data: isGiver ? { giverReturnAt: new Date() } : { receiverReturnAt: new Date() } });
      if (loan.giverReturnAt && loan.receiverReturnAt) {
        notes.push(...(await this.finishReturn(tx, e)));
      } else {
        notes.push({
          userId: isGiver ? e.receiverId : e.giverId,
          type: 'RETURN_PENDING',
          title: `${user.name} confirmed the return of "${e.listing.title}"`,
          body: `Please confirm on your side. It completes automatically in ${HANDOVER_AUTO_COMPLETE_DAYS} days unless you report a problem.`,
          link: `/exchanges/${id}`,
          email: true,
        });
      }
      return { ok: true };
    });
  }

  private async finishReturn(tx: Tx, e: Awaited<ReturnType<ExchangesService['load']>>): Promise<NotifyInput[]> {
    await tx.loan.update({ where: { exchangeId: e.id }, data: { returnedAt: new Date() } });
    await tx.exchange.update({ where: { id: e.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
    await tx.itemRequest.update({ where: { id: e.requestId }, data: { status: 'COMPLETED', closedAt: new Date() } });
    await tx.listing.update({ where: { id: e.listingId }, data: { status: 'PUBLISHED' } });
    const notes: NotifyInput[] = [e.giverId, e.receiverId].map((uid) => ({
      userId: uid, type: 'LOAN_RETURNED', title: `Returned: "${e.listing.title}"`, body: 'The loan is complete. Leave a review!', link: `/exchanges/${e.id}`,
    }));
    notes.push(...(await this.queue.advance(tx, e.listingId)));
    return notes;
  }

  /** Either side may cancel before anyone confirms the handover. Paid exchanges need an Admin (test refund). */
  async cancel(user: AuthUser, id: string) {
    const head = await this.prisma.exchange.findUnique({ where: { id }, select: { listingId: true } });
    if (!head) throw NotFound('Exchange');
    return this.queue.run(head.listingId, async (tx, notes) => {
      const e = await this.load(tx, id);
      if (e.giverId !== user.id && e.receiverId !== user.id) throw Forbidden();
      if (e.status !== 'AWAITING_HANDOVER') throw Conflict('CANNOT_CANCEL', 'Only exchanges waiting for handover can be cancelled');
      if (e.giverHandoverAt || e.receiverHandoverAt) throw Conflict('HANDOVER_STARTED', 'A handover was already confirmed. Report a problem instead.');
      if (e.type === 'PAID') throw Conflict('PAID_EXCHANGE', 'This item is already paid for. Report a problem so an Admin can help.');
      await tx.exchange.update({ where: { id }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
      await tx.itemRequest.update({ where: { id: e.requestId }, data: { status: 'CANCELLED', closedAt: new Date() } });
      await tx.listing.update({ where: { id: e.listingId }, data: { status: 'PUBLISHED' } });
      notes.push({
        userId: e.giverId === user.id ? e.receiverId : e.giverId,
        type: 'EXCHANGE_CANCELLED',
        title: `Exchange cancelled: "${e.listing.title}"`,
        body: `${user.name} cancelled the exchange.`,
        link: `/exchanges/${id}`,
        email: true,
      });
      notes.push(...(await this.queue.advance(tx, e.listingId)));
      return { ok: true };
    });
  }

  /** Admin resolution of a disputed exchange. */
  async adminResolve(id: string, outcome: 'COMPLETE' | 'CANCEL') {
    const head = await this.prisma.exchange.findUnique({ where: { id }, select: { listingId: true } });
    if (!head) throw NotFound('Exchange');
    return this.queue.run(head.listingId, async (tx, notes) => {
      const e = await this.load(tx, id);
      if (!LIVE.includes(e.status as any)) throw Conflict('NOT_LIVE', 'This exchange is already closed');
      if (outcome === 'COMPLETE') {
        if (e.loan) notes.push(...(await this.finishReturn(tx, e)));
        else {
          await tx.exchange.update({ where: { id }, data: { status: 'AWAITING_HANDOVER', giverHandoverAt: e.giverHandoverAt ?? new Date(), receiverHandoverAt: e.receiverHandoverAt ?? new Date() } });
          notes.push(...(await this.finishHandover(tx, { ...e, type: e.type === 'BORROW' ? 'FREE' : e.type } as any)));
        }
      } else {
        await tx.exchange.update({ where: { id }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
        await tx.itemRequest.update({ where: { id: e.requestId }, data: { status: 'CANCELLED', closedAt: new Date() } });
        await tx.listing.update({ where: { id: e.listingId }, data: { status: 'PUBLISHED' } });
        for (const uid of [e.giverId, e.receiverId])
          notes.push({ userId: uid, type: 'EXCHANGE_CANCELLED', title: `Exchange closed by an Admin: "${e.listing.title}"`, body: 'An Admin reviewed the report and cancelled this exchange.', link: `/exchanges/${id}` });
        notes.push(...(await this.queue.advance(tx, e.listingId)));
      }
      return { ok: true };
    });
  }

  /** Background: auto-complete one-sided confirmations after 3 days, loan reminders and overdue notices. */
  async runMaintenance() {
    const cutoff = ago(days(HANDOVER_AUTO_COMPLETE_DAYS));
    const pendingHandovers = await this.prisma.exchange.findMany({
      where: {
        status: 'AWAITING_HANDOVER',
        OR: [
          { giverHandoverAt: { lt: cutoff }, receiverHandoverAt: null },
          { receiverHandoverAt: { lt: cutoff }, giverHandoverAt: null },
        ],
      },
      select: { id: true, listingId: true },
    });
    for (const p of pendingHandovers) {
      await this.queue.run(p.listingId, async (tx, notes) => {
        const e = await this.load(tx, p.id);
        if (e.status !== 'AWAITING_HANDOVER') return;
        await tx.exchange.update({ where: { id: e.id }, data: { giverHandoverAt: e.giverHandoverAt ?? new Date(), receiverHandoverAt: e.receiverHandoverAt ?? new Date() } });
        notes.push(...(await this.finishHandover(tx, e)));
      });
    }
    const pendingReturns = await this.prisma.loan.findMany({
      where: {
        returnedAt: null,
        exchange: { status: 'ON_LOAN' },
        OR: [
          { giverReturnAt: { lt: cutoff }, receiverReturnAt: null },
          { receiverReturnAt: { lt: cutoff }, giverReturnAt: null },
        ],
      },
      select: { id: true, exchange: { select: { id: true, listingId: true } } },
    });
    for (const l of pendingReturns) {
      await this.queue.run(l.exchange.listingId, async (tx, notes) => {
        const e = await this.load(tx, l.exchange.id);
        if (e.status !== 'ON_LOAN') return;
        notes.push(...(await this.finishReturn(tx, e)));
      });
    }

    // Reminder one day before the due date, and an overdue notice once.
    const dueSoon = await this.prisma.loan.findMany({
      where: { returnedAt: null, reminderSentAt: null, dueAt: { lt: fromNow(hours(24)), gt: new Date() }, exchange: { status: 'ON_LOAN' } },
      include: { exchange: { include: { listing: { select: { title: true } } } } },
    });
    for (const l of dueSoon) {
      await this.prisma.loan.update({ where: { id: l.id }, data: { reminderSentAt: new Date() } });
      await this.notifications.notify({
        userId: l.exchange.receiverId, type: 'LOAN_DUE_SOON', title: `"${l.exchange.listing.title}" is due tomorrow`,
        body: `Please return it by ${l.dueAt.toDateString()}.`, link: `/exchanges/${l.exchangeId}`, email: true,
      });
    }
    const overdue = await this.prisma.loan.findMany({
      where: { returnedAt: null, overdueNotifiedAt: null, dueAt: { lt: new Date() }, exchange: { status: 'ON_LOAN' } },
      include: { exchange: { include: { listing: { select: { title: true } } } } },
    });
    for (const l of overdue) {
      await this.prisma.loan.update({ where: { id: l.id }, data: { overdueNotifiedAt: new Date() } });
      await this.notifications.notifyMany([
        { userId: l.exchange.receiverId, type: 'LOAN_OVERDUE', title: `Overdue: "${l.exchange.listing.title}"`, body: 'This loan is past its due date. Please return it as soon as possible.', link: `/exchanges/${l.exchangeId}`, email: true },
        { userId: l.exchange.giverId, type: 'LOAN_OVERDUE', title: `Overdue: "${l.exchange.listing.title}"`, body: 'The borrower has not returned your item yet. You can message them or report a problem.', link: `/exchanges/${l.exchangeId}` },
      ]);
    }
    return { autoCompleted: pendingHandovers.length + pendingReturns.length, reminders: dueSoon.length, overdue: overdue.length };
  }
}

@Controller('exchanges')
@Auth()
export class ExchangesController {
  constructor(private readonly exchanges: ExchangesService) {}

  @Get('mine')
  mine(@CurrentUser() u: AuthUser) {
    return this.exchanges.mine(u.id);
  }
  @Get(':id')
  detail(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.exchanges.detail(u, id);
  }
  @Post(':id/handover')
  handover(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.exchanges.handover(u, id);
  }
  @Post(':id/return')
  returned(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.exchanges.confirmReturn(u, id);
  }
  @Post(':id/cancel')
  cancel(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.exchanges.cancel(u, id);
  }
}

@Module({ imports: [RequestsModule], controllers: [ExchangesController], providers: [ExchangesService], exports: [ExchangesService] })
export class ExchangesModule {}
