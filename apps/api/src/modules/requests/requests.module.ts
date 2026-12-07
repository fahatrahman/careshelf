import { Body, Controller, Get, Injectable, Module, Param, Post } from '@nestjs/common';
import { createRequestSchema } from '@careshelf/contracts';
import { Auth, AuthUser, CurrentUser } from '../../common/auth';
import { BadRequest, Conflict, Forbidden, NotFound } from '../../common/errors';
import { ZodPipe } from '../../common/zod.pipe';
import { PrismaService, Tx } from '../../database/prisma.service';
import { NotifyInput } from '../notifications/notifications.service';
import { QueueService } from './queue.service';

const REQUESTABLE = ['PUBLISHED', 'RESERVED', 'ON_LOAN'];

@Injectable()
export class RequestsService {
  constructor(private readonly prisma: PrismaService, private readonly queue: QueueService) {}

  private async loadForUpdate(tx: Tx, id: string) {
    const r = await tx.itemRequest.findUnique({
      where: { id },
      include: { listing: true, requester: { select: { id: true, name: true } } },
    });
    if (!r) throw NotFound('Request');
    return r;
  }

  async create(user: AuthUser, input: { listingId: string; message?: string; borrowDays?: number }) {
    return this.queue.run(input.listingId, async (tx, notes) => {
      const listing = await tx.listing.findUnique({ where: { id: input.listingId }, include: { owner: { select: { status: true } } } });
      if (!listing || listing.hiddenAt || listing.owner.status !== 'ACTIVE') throw NotFound('Item');
      if (listing.ownerId === user.id) throw BadRequest('OWN_ITEM', 'You cannot request your own item');
      if (!REQUESTABLE.includes(listing.status)) throw Conflict('NOT_AVAILABLE', 'This item is not accepting requests');
      const existing = await tx.itemRequest.findFirst({
        where: { listingId: listing.id, requesterId: user.id, status: { in: ['QUEUED', 'OFFERED', 'APPROVED'] } },
      });
      if (existing) throw Conflict('ALREADY_REQUESTED', 'You already have an active request for this item');
      let borrowDays: number | null = null;
      if (listing.type === 'BORROW') {
        borrowDays = Math.min(input.borrowDays ?? listing.maxBorrowDays ?? 7, listing.maxBorrowDays ?? 60);
      }
      const request = await tx.itemRequest.create({
        data: { listingId: listing.id, requesterId: user.id, message: input.message, borrowDays },
      });
      notes.push({
        userId: listing.ownerId,
        type: 'NEW_REQUEST',
        title: `New request for "${listing.title}"`,
        body: `${user.name} joined the queue${input.message ? `: "${input.message.slice(0, 120)}"` : '.'}`,
        link: '/requests?tab=received',
        email: true,
      });
      notes.push(...(await this.queue.advance(tx, listing.id)));
      const fresh = await tx.itemRequest.findUniqueOrThrow({ where: { id: request.id } });
      return { id: fresh.id, status: fresh.status };
    });
  }

  /** Giver confirms the offered requester (Free and Borrow). Paid items are confirmed by verified payment instead. */
  async confirm(user: AuthUser, id: string) {
    const head = await this.prisma.itemRequest.findUnique({ where: { id }, select: { listingId: true } });
    if (!head) throw NotFound('Request');
    return this.queue.run(head.listingId, async (tx, notes) => {
      const r = await this.loadForUpdate(tx, id);
      if (r.listing.ownerId !== user.id) throw Forbidden('Only the giver can confirm');
      if (r.listing.type === 'PAID') throw BadRequest('PAYMENT_CONFIRMS', 'For paid items, the buyer confirms by paying');
      if (r.status !== 'OFFERED') throw Conflict('NOT_OFFERED', 'This request is not waiting for confirmation');
      if (r.offerExpiresAt && r.offerExpiresAt < new Date()) throw Conflict('OFFER_EXPIRED', 'The 24-hour window has passed');
      const exchange = await createExchange(tx, r);
      notes.push({
        userId: r.requesterId,
        type: 'REQUEST_APPROVED',
        title: `Approved: "${r.listing.title}"`,
        body: `${user.name} confirmed you. Contact details are now visible — arrange the handover.`,
        link: `/exchanges/${exchange.id}`,
        email: true,
      });
      return { exchangeId: exchange.id };
    });
  }

  /** Giver passes the current offer to the next person in the queue. */
  async pass(user: AuthUser, id: string) {
    const head = await this.prisma.itemRequest.findUnique({ where: { id }, select: { listingId: true } });
    if (!head) throw NotFound('Request');
    return this.queue.run(head.listingId, async (tx, notes) => {
      const r = await this.loadForUpdate(tx, id);
      if (r.listing.ownerId !== user.id) throw Forbidden('Only the giver can pass to the next person');
      if (r.status !== 'OFFERED') throw Conflict('NOT_OFFERED', 'Only the current offer can be passed');
      await tx.itemRequest.update({ where: { id }, data: { status: 'DECLINED', closedAt: new Date() } });
      notes.push({
        userId: r.requesterId,
        type: 'REQUEST_PASSED',
        title: `"${r.listing.title}" moved to the next person`,
        body: 'The giver passed the item to the next person in the queue.',
        link: `/items/${r.listingId}`,
      });
      notes.push(...(await this.queue.advance(tx, r.listingId)));
      return { ok: true };
    });
  }

  /** Requester leaves the queue (or gives up their turn). */
  async cancel(user: AuthUser, id: string) {
    const head = await this.prisma.itemRequest.findUnique({ where: { id }, select: { listingId: true } });
    if (!head) throw NotFound('Request');
    return this.queue.run(head.listingId, async (tx, notes) => {
      const r = await this.loadForUpdate(tx, id);
      if (r.requesterId !== user.id) throw Forbidden('Only the requester can cancel');
      if (!['QUEUED', 'OFFERED'].includes(r.status)) throw Conflict('CANNOT_CANCEL', 'This request can no longer be cancelled here');
      await tx.itemRequest.update({ where: { id }, data: { status: 'CANCELLED', closedAt: new Date() } });
      if (r.status === 'OFFERED') {
        notes.push({
          userId: r.listing.ownerId,
          type: 'REQUEST_CANCELLED',
          title: `${user.name} withdrew from "${r.listing.title}"`,
          body: 'The item moves to the next person in the queue.',
          link: '/requests?tab=received',
        });
        notes.push(...(await this.queue.advance(tx, r.listingId)));
      }
      return { ok: true };
    });
  }

  async mine(userId: string) {
    const rows = await this.prisma.itemRequest.findMany({
      where: { requesterId: userId },
      orderBy: { createdAt: 'desc' },
      include: {
        listing: { select: { id: true, title: true, type: true, price: true, status: true, images: { take: 1, orderBy: { position: 'asc' }, select: { url: true } }, owner: { select: { id: true, name: true } } } },
        exchange: { select: { id: true, status: true } },
      },
    });
    return Promise.all(
      rows.map(async (r) => ({
        id: r.id,
        status: r.status,
        createdAt: r.createdAt,
        offerExpiresAt: r.offerExpiresAt,
        borrowDays: r.borrowDays,
        exchange: r.exchange,
        position:
          r.status === 'QUEUED'
            ? 1 + (await this.prisma.itemRequest.count({ where: { listingId: r.listingId, status: 'QUEUED', createdAt: { lt: r.createdAt } } }))
            : null,
        listing: { ...r.listing, imageUrl: r.listing.images[0]?.url ?? null, images: undefined },
      })),
    );
  }

  /** Queues on the items I own. */
  async received(userId: string) {
    const listings = await this.prisma.listing.findMany({
      where: { ownerId: userId, status: { not: 'REMOVED' }, requests: { some: {} } },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true, title: true, type: true, price: true, status: true,
        images: { take: 1, orderBy: { position: 'asc' }, select: { url: true } },
        requests: {
          where: { status: { in: ['QUEUED', 'OFFERED', 'APPROVED'] } },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true, status: true, message: true, borrowDays: true, createdAt: true, offerExpiresAt: true,
            requester: { select: { id: true, name: true, avatarUrl: true, area: true } },
            exchange: { select: { id: true, status: true } },
          },
        },
      },
    });
    return listings
      .filter((l) => l.requests.length)
      .map((l) => ({ ...l, imageUrl: l.images[0]?.url ?? null, images: undefined }));
  }
}

/** Approves a request and opens the exchange. Shared by giver confirmation and verified payment. */
export async function createExchange(tx: Tx, r: { id: string; listingId: string; requesterId: string; listing: { ownerId: string; type: any; price: number | null } }) {
  await tx.itemRequest.update({ where: { id: r.id }, data: { status: 'APPROVED', approvedAt: new Date() } });
  await tx.listing.update({ where: { id: r.listingId }, data: { status: 'RESERVED' } });
  return tx.exchange.create({
    data: {
      requestId: r.id,
      listingId: r.listingId,
      giverId: r.listing.ownerId,
      receiverId: r.requesterId,
      type: r.listing.type,
      agreedPrice: r.listing.type === 'PAID' ? r.listing.price : null,
    },
  });
}

@Controller('requests')
@Auth()
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  @Post()
  @Auth('verified')
  create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(createRequestSchema)) body: { listingId: string; message?: string; borrowDays?: number }) {
    return this.requests.create(u, body);
  }
  @Get('mine')
  mine(@CurrentUser() u: AuthUser) {
    return this.requests.mine(u.id);
  }
  @Get('received')
  received(@CurrentUser() u: AuthUser) {
    return this.requests.received(u.id);
  }
  @Post(':id/confirm')
  @Auth('verified')
  confirm(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.requests.confirm(u, id);
  }
  @Post(':id/pass')
  @Auth('verified')
  pass(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.requests.pass(u, id);
  }
  @Post(':id/cancel')
  cancel(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.requests.cancel(u, id);
  }
}

export type { NotifyInput };

@Module({ controllers: [RequestsController], providers: [RequestsService, QueueService], exports: [QueueService, RequestsService] })
export class RequestsModule {}
