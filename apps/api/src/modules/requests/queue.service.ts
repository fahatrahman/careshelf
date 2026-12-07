import { Injectable, Logger } from '@nestjs/common';
import { OFFER_WINDOW_HOURS } from '@careshelf/contracts';
import { fromNow, hours } from '../../common/time';
import { PrismaService, Tx } from '../../database/prisma.service';
import { NotificationsService, NotifyInput } from '../notifications/notifications.service';

/**
 * The fair first-come, first-served queue.
 * Rules (decided by the product owner, 7 Dec 2026):
 *  - The system offers an available item to the oldest queued request automatically; the giver does not pick.
 *  - The offer lasts 24 hours. Free/Borrow: the giver presses Confirm. Paid: the buyer's verified payment confirms.
 *  - If nobody confirms in time the offer expires and the next person is offered automatically.
 *  - The giver may "pass to next" early.
 * All transitions run inside a transaction that locks the listing row, so two actions cannot race.
 */
@Injectable()
export class QueueService {
  private readonly logger = new Logger('Queue');
  constructor(private readonly prisma: PrismaService, private readonly notifications: NotificationsService) {}

  async lockListing(tx: Tx, listingId: string) {
    await tx.$queryRaw`SELECT id FROM "Listing" WHERE id = ${listingId} FOR UPDATE`;
  }

  /** Offers the item to the next queued request if nobody controls it. Returns notifications to send after commit. */
  async advance(tx: Tx, listingId: string): Promise<NotifyInput[]> {
    const listing = await tx.listing.findUnique({ where: { id: listingId } });
    if (!listing || listing.status !== 'PUBLISHED' || listing.hiddenAt) return [];
    const controlling = await tx.itemRequest.count({ where: { listingId, status: { in: ['OFFERED', 'APPROVED'] } } });
    if (controlling) return [];
    const next = await tx.itemRequest.findFirst({
      where: { listingId, status: 'QUEUED', requester: { status: 'ACTIVE' } },
      orderBy: { createdAt: 'asc' },
      include: { requester: { select: { name: true } } },
    });
    if (!next) return [];
    await tx.itemRequest.update({
      where: { id: next.id },
      data: { status: 'OFFERED', offeredAt: new Date(), offerExpiresAt: fromNow(hours(OFFER_WINDOW_HOURS)) },
    });
    const paid = listing.type === 'PAID';
    return [
      {
        userId: next.requesterId,
        type: 'OFFER_RECEIVED',
        title: `It's your turn for "${listing.title}"`,
        body: paid
          ? `You are first in the queue. Chat with the seller and pay within ${OFFER_WINDOW_HOURS} hours to secure it.`
          : `You are first in the queue. Chat with the giver — they will confirm within ${OFFER_WINDOW_HOURS} hours.`,
        link: `/items/${listing.id}`,
        email: true,
      },
      {
        userId: listing.ownerId,
        type: 'OFFER_STARTED',
        title: `"${listing.title}" offered to ${next.requester.name}`,
        body: paid
          ? `${next.requester.name} has ${OFFER_WINDOW_HOURS} hours to pay. You can still adjust the price before they pay.`
          : `Talk with ${next.requester.name} and press Confirm within ${OFFER_WINDOW_HOURS} hours, or pass to the next person.`,
        link: `/requests?tab=received`,
      },
    ];
  }

  /** Runs a queue transaction for one listing, then sends notifications. */
  async run<T>(listingId: string, work: (tx: Tx, notes: NotifyInput[]) => Promise<T>): Promise<T> {
    const notes: NotifyInput[] = [];
    const result = await this.prisma.$transaction(async (tx) => {
      await this.lockListing(tx, listingId);
      return work(tx, notes);
    });
    if (notes.length) await this.notifications.notifyMany(notes).catch((e) => this.logger.warn(e.message));
    return result;
  }

  /** Expires offers whose 24 hours have passed and moves the queue on. Safe to run repeatedly. */
  async expireDueOffers() {
    const due = await this.prisma.itemRequest.findMany({
      where: { status: 'OFFERED', offerExpiresAt: { lt: new Date() } },
      select: { id: true, listingId: true },
      take: 100,
    });
    for (const r of due) {
      await this.run(r.listingId, async (tx, notes) => {
        const current = await tx.itemRequest.findUnique({ where: { id: r.id }, include: { listing: { select: { title: true, id: true } } } });
        if (!current || current.status !== 'OFFERED' || !current.offerExpiresAt || current.offerExpiresAt > new Date()) return;
        await tx.itemRequest.update({ where: { id: r.id }, data: { status: 'EXPIRED', closedAt: new Date() } });
        notes.push({
          userId: current.requesterId,
          type: 'OFFER_EXPIRED',
          title: `Your turn for "${current.listing.title}" has expired`,
          body: 'The 24-hour window passed, so the item moved to the next person in the queue.',
          link: `/items/${current.listing.id}`,
        });
        notes.push(...(await this.advance(tx, r.listingId)));
      });
    }
    return due.length;
  }
}
