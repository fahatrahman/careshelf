import { Body, Controller, Delete, Get, Injectable, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { createListingSchema, listingQuerySchema, setPriceSchema, updateListingSchema } from '@careshelf/contracts';
import type { CreateListingInput, ListingQuery, UpdateListingInput } from '@careshelf/contracts';
import type { Prisma } from '@careshelf/database';
import { Auth, AuthUser, CurrentUser, OptionalAuth } from '../../common/auth';
import { BadRequest, Conflict, Forbidden, NotFound } from '../../common/errors';
import { ZodPipe } from '../../common/zod.pipe';
import { PrismaService } from '../../database/prisma.service';
import { UsersModule, UsersService } from '../users/users.module';
import { QueueService } from '../requests/queue.service';
import { RequestsModule } from '../requests/requests.module';

export const VISIBLE_STATUSES = ['PUBLISHED', 'RESERVED', 'ON_LOAN'] as const;
export const REQUESTABLE_STATUSES = ['PUBLISHED', 'RESERVED', 'ON_LOAN'] as const;

const safeImage = (url: string) => url.startsWith('/api/uploads/') || url.startsWith('https://');

export const listingCardSelect = {
  id: true, type: true, title: true, category: true, condition: true, area: true, price: true, maxBorrowDays: true,
  status: true, createdAt: true, hiddenAt: true,
  images: { orderBy: { position: 'asc' }, take: 1, select: { url: true } },
  owner: { select: { id: true, name: true, avatarUrl: true } },
  _count: { select: { requests: { where: { status: { in: ['QUEUED', 'OFFERED'] } } } } },
} satisfies Prisma.ListingSelect;

export const toCard = (l: any) => ({
  id: l.id, type: l.type, title: l.title, category: l.category, condition: l.condition, area: l.area, price: l.price,
  maxBorrowDays: l.maxBorrowDays, status: l.status, createdAt: l.createdAt, hidden: !!l.hiddenAt,
  imageUrl: l.images?.[0]?.url ?? null, owner: l.owner, queueLength: l._count?.requests ?? 0,
});

@Injectable()
export class ListingsService {
  constructor(private readonly prisma: PrismaService, private readonly users: UsersService, private readonly queue: QueueService) {}

  async search(q: ListingQuery) {
    const where: Prisma.ListingWhereInput = {
      hiddenAt: null,
      status: { in: [...VISIBLE_STATUSES] },
      owner: { status: 'ACTIVE' },
      ...(q.type && { type: q.type }),
      ...(q.category && { category: q.category }),
      ...(q.area && { area: q.area }),
      ...(q.condition && { condition: q.condition }),
      ...((q.minPrice != null || q.maxPrice != null) && { price: { gte: q.minPrice, lte: q.maxPrice } }),
      ...(q.q && {
        OR: [
          { title: { contains: q.q, mode: 'insensitive' } },
          { description: { contains: q.q, mode: 'insensitive' } },
        ],
      }),
    };
    const orderBy: Prisma.ListingOrderByWithRelationInput =
      q.sort === 'oldest' ? { createdAt: 'asc' } : q.sort === 'price_asc' ? { price: 'asc' } : q.sort === 'price_desc' ? { price: 'desc' } : { createdAt: 'desc' };
    const [items, total] = await Promise.all([
      this.prisma.listing.findMany({ where, orderBy, skip: (q.page - 1) * q.pageSize, take: q.pageSize, select: listingCardSelect }),
      this.prisma.listing.count({ where }),
    ]);
    return { items: items.map(toCard), total, page: q.page, pageSize: q.pageSize };
  }

  async stats() {
    const [free, paid, borrow, wanted, members, completed] = await Promise.all([
      this.prisma.listing.count({ where: { type: 'FREE', hiddenAt: null, status: { in: [...VISIBLE_STATUSES] } } }),
      this.prisma.listing.count({ where: { type: 'PAID', hiddenAt: null, status: { in: [...VISIBLE_STATUSES] } } }),
      this.prisma.listing.count({ where: { type: 'BORROW', hiddenAt: null, status: { in: [...VISIBLE_STATUSES] } } }),
      this.prisma.wantedPost.count({ where: { status: 'ACTIVE', hiddenAt: null } }),
      this.prisma.user.count({ where: { status: 'ACTIVE' } }),
      this.prisma.exchange.count({ where: { status: 'COMPLETED' } }),
    ]);
    return { free, paid, borrow, wanted, members, completed };
  }

  async detail(id: string, viewer?: AuthUser) {
    const l = await this.prisma.listing.findUnique({
      where: { id },
      include: {
        images: { orderBy: { position: 'asc' } },
        owner: { select: { id: true, name: true, area: true, avatarUrl: true, createdAt: true, status: true } },
      },
    });
    const isOwner = viewer?.id === l?.ownerId;
    const isAdmin = viewer?.role === 'ADMIN';
    if (!l || ((l.hiddenAt || l.status === 'REMOVED' || l.owner.status === 'SUSPENDED') && !isOwner && !isAdmin)) throw NotFound('Item');

    const [queueLength, rating, myRequest, liveExchange] = await Promise.all([
      this.prisma.itemRequest.count({ where: { listingId: id, status: { in: ['QUEUED', 'OFFERED'] } } }),
      this.users.rating(l.ownerId),
      viewer && !isOwner
        ? this.prisma.itemRequest.findFirst({
            where: { listingId: id, requesterId: viewer.id, status: { in: ['QUEUED', 'OFFERED', 'APPROVED'] } },
            include: { exchange: { select: { id: true } } },
          })
        : null,
      isOwner || isAdmin
        ? this.prisma.exchange.findFirst({ where: { listingId: id, status: { in: ['AWAITING_HANDOVER', 'ON_LOAN', 'DISPUTED'] } }, select: { id: true, status: true } })
        : null,
    ]);
    let position: number | null = null;
    if (myRequest?.status === 'QUEUED') {
      position = 1 + (await this.prisma.itemRequest.count({ where: { listingId: id, status: 'QUEUED', createdAt: { lt: myRequest.createdAt } } }));
    }
    const { owner, ...rest } = l;
    return {
      ...rest,
      hidden: !!l.hiddenAt,
      owner: { id: owner.id, name: owner.name, area: owner.area, avatarUrl: owner.avatarUrl, memberSince: owner.createdAt, rating },
      queueLength,
      viewer: {
        isOwner,
        isAdmin,
        request: myRequest
          ? { id: myRequest.id, status: myRequest.status, offerExpiresAt: myRequest.offerExpiresAt, position, exchangeId: myRequest.exchange?.id ?? null }
          : null,
      },
      liveExchange,
    };
  }

  mine(userId: string) {
    return this.prisma.listing
      .findMany({ where: { ownerId: userId, status: { not: 'REMOVED' } }, orderBy: { createdAt: 'desc' }, select: { ...listingCardSelect, hiddenReason: true } })
      .then((ls) => ls.map((l) => ({ ...toCard(l), hiddenReason: l.hiddenReason })));
  }

  async create(userId: string, input: CreateListingInput) {
    if (!input.imageUrls.every(safeImage)) throw BadRequest('BAD_IMAGE', 'Upload photos through CareShelf');
    const { imageUrls, ...data } = input;
    const l = await this.prisma.listing.create({
      data: {
        ...data,
        price: data.type === 'PAID' ? data.price : null,
        maxBorrowDays: data.type === 'BORROW' ? data.maxBorrowDays : null,
        returnTerms: data.type === 'BORROW' ? data.returnTerms : null,
        ownerId: userId,
        images: { create: imageUrls.map((url, position) => ({ url, position })) },
      },
    });
    return { id: l.id };
  }

  private async owned(id: string, userId: string) {
    const l = await this.prisma.listing.findUnique({ where: { id } });
    if (!l || l.status === 'REMOVED') throw NotFound('Item');
    if (l.ownerId !== userId) throw Forbidden('Only the owner can change this item');
    return l;
  }

  async update(id: string, userId: string, input: UpdateListingInput) {
    const l = await this.owned(id, userId);
    if (input.imageUrls && !input.imageUrls.every(safeImage)) throw BadRequest('BAD_IMAGE', 'Upload photos through CareShelf');
    if (input.price !== undefined && l.type === 'PAID') await this.assertPriceEditable(id);
    const { imageUrls, ...data } = input;
    await this.prisma.$transaction(async (tx) => {
      await tx.listing.update({
        where: { id },
        data: {
          ...data,
          price: l.type === 'PAID' ? (data.price ?? undefined) : null,
          maxBorrowDays: l.type === 'BORROW' ? (data.maxBorrowDays ?? undefined) : null,
        },
      });
      if (imageUrls) {
        await tx.listingImage.deleteMany({ where: { listingId: id } });
        await tx.listingImage.createMany({ data: imageUrls.map((url, position) => ({ listingId: id, url, position })) });
      }
    });
    return { ok: true };
  }

  /** The seller may change the price (e.g. after negotiating in chat) until a payment has started or completed. */
  private async assertPriceEditable(listingId: string) {
    const blocking = await this.prisma.payment.findFirst({
      where: { listingId, OR: [{ status: 'PAID' }, { status: 'INITIATED', createdAt: { gt: new Date(Date.now() - 30 * 60_000) } }] },
    });
    if (blocking) throw Conflict('PAYMENT_IN_PROGRESS', 'The buyer has already started paying, so the price can no longer change');
  }

  async setPrice(id: string, userId: string, price: number) {
    const l = await this.owned(id, userId);
    if (l.type !== 'PAID') throw BadRequest('NOT_PAID_ITEM', 'Only paid items have a price');
    if (l.status === 'COMPLETED') throw Conflict('ITEM_CLOSED', 'This item is already sold');
    await this.assertPriceEditable(id);
    await this.prisma.listing.update({ where: { id }, data: { price } });
    return { ok: true, price };
  }

  async setPaused(id: string, userId: string, paused: boolean) {
    const l = await this.owned(id, userId);
    if (paused && l.status !== 'PUBLISHED') throw Conflict('CANNOT_PAUSE', 'Only available items can be paused');
    if (!paused && l.status !== 'PAUSED') throw Conflict('NOT_PAUSED', 'This item is not paused');
    if (paused) {
      const offered = await this.prisma.itemRequest.count({ where: { listingId: id, status: 'OFFERED' } });
      if (offered) throw Conflict('OFFER_ACTIVE', 'Someone currently has their 24-hour turn. Pass or confirm first.');
    }
    await this.queue.run(id, async (tx, notes) => {
      await tx.listing.update({ where: { id }, data: { status: paused ? 'PAUSED' : 'PUBLISHED' } });
      if (!paused) notes.push(...(await this.queue.advance(tx, id)));
    });
    return { ok: true };
  }

  async remove(id: string, userId: string) {
    const l = await this.owned(id, userId);
    const live = await this.prisma.exchange.count({ where: { listingId: id, status: { in: ['AWAITING_HANDOVER', 'ON_LOAN', 'DISPUTED'] } } });
    if (live) throw Conflict('EXCHANGE_IN_PROGRESS', 'Finish or cancel the current exchange before removing this item');
    await this.prisma.$transaction([
      this.prisma.listing.update({ where: { id: l.id }, data: { status: 'REMOVED' } }),
      this.prisma.itemRequest.updateMany({ where: { listingId: id, status: { in: ['QUEUED', 'OFFERED'] } }, data: { status: 'CANCELLED', closedAt: new Date() } }),
    ]);
    return { ok: true };
  }
}

@Controller('listings')
export class ListingsController {
  constructor(private readonly listings: ListingsService) {}

  @Get()
  search(@Query(new ZodPipe(listingQuerySchema)) q: ListingQuery) {
    return this.listings.search(q);
  }

  @Get('stats')
  stats() {
    return this.listings.stats();
  }

  @Get('mine')
  @Auth()
  mine(@CurrentUser() u: AuthUser) {
    return this.listings.mine(u.id);
  }

  @Get(':id')
  @OptionalAuth()
  detail(@Param('id') id: string, @CurrentUser() u?: AuthUser) {
    return this.listings.detail(id, u);
  }

  @Post()
  @Auth('verified')
  create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(createListingSchema)) body: CreateListingInput) {
    return this.listings.create(u.id, body);
  }

  @Patch(':id')
  @Auth('verified')
  update(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(updateListingSchema)) body: UpdateListingInput) {
    return this.listings.update(id, u.id, body);
  }

  @Patch(':id/price')
  @Auth('verified')
  price(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(setPriceSchema)) body: { price: number }) {
    return this.listings.setPrice(id, u.id, body.price);
  }

  @Post(':id/pause')
  @Auth('verified')
  pause(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    return this.listings.setPaused(id, u.id, true);
  }

  @Post(':id/resume')
  @Auth('verified')
  resume(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    return this.listings.setPaused(id, u.id, false);
  }

  @Delete(':id')
  @Auth()
  remove(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    return this.listings.remove(id, u.id);
  }
}

@Module({ imports: [UsersModule, RequestsModule], controllers: [ListingsController], providers: [ListingsService], exports: [ListingsService] })
export class ListingsModule {}
