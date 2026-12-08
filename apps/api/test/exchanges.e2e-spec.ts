import { ExchangesService } from '../src/modules/exchanges/exchanges.module';
import { QueueService } from '../src/modules/requests/queue.service';
import { hoursAgo, startApp, type Member, type TestApp } from './helpers';

/** WBS Requirement 3: the fair queue, the 24-hour offer, handover and borrowing (3.6, 3.7), plus reviews (2.4) and privacy (2.2). */
describe('Queue and exchanges', () => {
  let t: TestApp;
  let queue: QueueService;
  let exchanges: ExchangesService;
  beforeAll(async () => {
    t = await startApp();
    queue = t.app.get(QueueService);
    exchanges = t.app.get(ExchangesService);
  });
  afterAll(async () => { await t.close(); });

  const request = async (m: Member, listingId: string, extra = {}) => {
    const r = await m.post('/requests', { listingId, ...extra });
    if (r.status !== 201) throw new Error(JSON.stringify(r.body));
    return r.body.id as string;
  };
  const status = async (requestId: string) => (await t.prisma.itemRequest.findUniqueOrThrow({ where: { id: requestId } })).status;
  const listingStatus = async (id: string) => (await t.prisma.listing.findUniqueOrThrow({ where: { id } })).status;

  /** Giver + three people queued for one free item. */
  async function queued() {
    const giver = await t.member();
    const [a, b, c] = [await t.member(), await t.member(), await t.member()];
    const item = await t.listing(giver, 'FREE');
    const ra = await request(a, item);
    const rb = await request(b, item);
    const rc = await request(c, item);
    return { giver, a, b, c, item, ra, rb, rc };
  }

  describe('fair queue (3.6)', () => {
    it('offers the item to the first person only, with a 24-hour window', async () => {
      const { ra, rb, rc } = await queued();
      expect([await status(ra), await status(rb), await status(rc)]).toEqual(['OFFERED', 'QUEUED', 'QUEUED']);
      const offer = await t.prisma.itemRequest.findUniqueOrThrow({ where: { id: ra } });
      const hours = (offer.offerExpiresAt!.getTime() - offer.offeredAt!.getTime()) / 3_600_000;
      expect(hours).toBeCloseTo(24, 1);
    });

    it('shows each person their place in the queue', async () => {
      const { item, b, c } = await queued();
      expect((await b.get(`/listings/${item}`)).body.viewer.request.position).toBe(1);
      expect((await c.get(`/listings/${item}`)).body.viewer.request.position).toBe(2);
    });

    it('stops the owner requesting their own item and stops double requests', async () => {
      const { giver, a, item } = await queued();
      expect((await giver.post('/requests', { listingId: item })).body.code).toBe('OWN_ITEM');
      expect((await a.post('/requests', { listingId: item })).body.code).toBe('ALREADY_REQUESTED');
    });

    it('lets only the giver confirm or pass', async () => {
      const { b, ra } = await queued();
      expect((await b.post(`/requests/${ra}/confirm`)).status).toBe(403);
      expect((await b.post(`/requests/${ra}/pass`)).status).toBe(403);
    });

    it('"Pass to next" moves the offer to the next person', async () => {
      const { giver, ra, rb, rc } = await queued();
      expect((await giver.post(`/requests/${ra}/pass`)).status).toBeLessThan(300);
      expect([await status(ra), await status(rb), await status(rc)]).toEqual(['DECLINED', 'OFFERED', 'QUEUED']);
    });

    it('moves on when the offered person withdraws', async () => {
      const { a, ra, rb } = await queued();
      expect((await a.post(`/requests/${ra}/cancel`)).status).toBeLessThan(300);
      expect([await status(ra), await status(rb)]).toEqual(['CANCELLED', 'OFFERED']);
    });

    it('a queued person leaving does not change the current offer', async () => {
      const { b, ra, rb, rc } = await queued();
      await b.post(`/requests/${rb}/cancel`);
      expect([await status(ra), await status(rb), await status(rc)]).toEqual(['OFFERED', 'CANCELLED', 'QUEUED']);
    });

    it('does not offer a paused item, and offers it again when resumed', async () => {
      const giver = await t.member();
      const a = await t.member();
      const item = await t.listing(giver, 'FREE');
      expect((await giver.post(`/listings/${item}/pause`)).status).toBeLessThan(300);
      expect((await a.post('/requests', { listingId: item })).body.code).toBe('NOT_AVAILABLE');
      await giver.post(`/listings/${item}/resume`);
      const ra = await request(a, item);
      expect(await status(ra)).toBe('OFFERED');
    });
  });

  describe('24-hour offer expiry', () => {
    it('expires an unconfirmed offer after 24 hours and offers the next person', async () => {
      const { ra, rb, rc } = await queued();
      await t.prisma.itemRequest.update({ where: { id: ra }, data: { offerExpiresAt: hoursAgo(0.01) } });
      await queue.expireDueOffers();
      expect([await status(ra), await status(rb), await status(rc)]).toEqual(['EXPIRED', 'OFFERED', 'QUEUED']);
    });

    it('does not touch an offer that still has time left', async () => {
      const { ra } = await queued();
      await queue.expireDueOffers();
      expect(await status(ra)).toBe('OFFERED');
    });

    it('refuses a late confirmation', async () => {
      const { giver, ra } = await queued();
      await t.prisma.itemRequest.update({ where: { id: ra }, data: { offerExpiresAt: hoursAgo(0.01) } });
      expect((await giver.post(`/requests/${ra}/confirm`)).body.code).toBe('OFFER_EXPIRED');
    });

    it('running the expiry job twice changes nothing more', async () => {
      const { ra, rb } = await queued();
      await t.prisma.itemRequest.update({ where: { id: ra }, data: { offerExpiresAt: hoursAgo(0.01) } });
      await queue.expireDueOffers();
      await queue.expireDueOffers();
      expect([await status(ra), await status(rb)]).toEqual(['EXPIRED', 'OFFERED']);
    });
  });

  describe('free item: confirm and two-sided handover (3.7)', () => {
    it('completes only after both people confirm the handover', async () => {
      const { giver, a, item, ra, rb } = await queued();
      const confirm = await giver.post(`/requests/${ra}/confirm`);
      expect(confirm.status).toBeLessThan(300);
      const ex = confirm.body.exchangeId;
      expect(await listingStatus(item)).toBe('RESERVED');

      await giver.post(`/exchanges/${ex}/handover`);
      expect((await t.prisma.exchange.findUniqueOrThrow({ where: { id: ex } })).status).toBe('AWAITING_HANDOVER');
      expect((await giver.post(`/exchanges/${ex}/handover`)).body.code).toBe('ALREADY_CONFIRMED');

      await a.post(`/exchanges/${ex}/handover`);
      expect((await t.prisma.exchange.findUniqueOrThrow({ where: { id: ex } })).status).toBe('COMPLETED');
      expect(await listingStatus(item)).toBe('COMPLETED');
      // Everyone still waiting is told the item is gone.
      expect(await status(rb)).toBe('DECLINED');
    });

    it('auto-completes 3 days after one side confirmed', async () => {
      const { giver, ra } = await queued();
      const ex = (await giver.post(`/requests/${ra}/confirm`)).body.exchangeId;
      await giver.post(`/exchanges/${ex}/handover`);
      await exchanges.runMaintenance();
      expect((await t.prisma.exchange.findUniqueOrThrow({ where: { id: ex } })).status).toBe('AWAITING_HANDOVER');
      await t.prisma.exchange.update({ where: { id: ex }, data: { giverHandoverAt: hoursAgo(3 * 24 + 1) } });
      await exchanges.runMaintenance();
      expect((await t.prisma.exchange.findUniqueOrThrow({ where: { id: ex } })).status).toBe('COMPLETED');
    });

    it('cancelling before handover puts the item back and offers the next person', async () => {
      const { giver, a, item, ra, rb } = await queued();
      const ex = (await giver.post(`/requests/${ra}/confirm`)).body.exchangeId;
      expect((await a.post(`/exchanges/${ex}/cancel`)).status).toBeLessThan(300);
      expect(await listingStatus(item)).toBe('PUBLISHED');
      expect(await status(rb)).toBe('OFFERED');
    });

    it('keeps outsiders out of the exchange', async () => {
      const { giver, c, ra } = await queued();
      const ex = (await giver.post(`/requests/${ra}/confirm`)).body.exchangeId;
      expect((await c.get(`/exchanges/${ex}`)).status).toBe(403);
      expect((await c.post(`/exchanges/${ex}/handover`)).status).toBe(403);
    });
  });

  describe('contact privacy (2.2)', () => {
    it('hides the phone number publicly and shows it to the approved partner', async () => {
      const giver = await t.member();
      const taker = await t.member();
      await giver.patch('/users/me/profile', { phone: '01712345678' });
      const item = await t.listing(giver, 'FREE');
      expect(JSON.stringify((await t.client().get(`/users/${giver.id}`)).body)).not.toContain('01712345678');
      expect(JSON.stringify((await taker.get(`/listings/${item}`)).body)).not.toContain('01712345678');
      const req = await request(taker, item);
      const ex = (await giver.post(`/requests/${req}/confirm`)).body.exchangeId;
      expect((await taker.get(`/exchanges/${ex}`)).body.giver.phone).toBe('01712345678');
    });
  });

  describe('borrowing (3.7)', () => {
    async function onLoan() {
      const lender = await t.member();
      const borrower = await t.member();
      const next = await t.member();
      const item = await t.listing(lender, 'BORROW', { maxBorrowDays: 7 });
      const req = await request(borrower, item, { borrowDays: 30 });
      const waiting = await request(next, item);
      const ex = (await lender.post(`/requests/${req}/confirm`)).body.exchangeId;
      await lender.post(`/exchanges/${ex}/handover`);
      await borrower.post(`/exchanges/${ex}/handover`);
      return { lender, borrower, item, ex, req, waiting };
    }

    it('starts a loan capped at the lender\'s maximum days', async () => {
      const { item, ex, req } = await onLoan();
      expect((await t.prisma.itemRequest.findUniqueOrThrow({ where: { id: req } })).borrowDays).toBe(7);
      const loan = await t.prisma.loan.findUniqueOrThrow({ where: { exchangeId: ex } });
      expect((loan.dueAt.getTime() - loan.startedAt.getTime()) / 86_400_000).toBeCloseTo(7, 1);
      expect(await listingStatus(item)).toBe('ON_LOAN');
    });

    it('needs both sides to confirm the return, then the item is lendable again', async () => {
      const { lender, borrower, item, ex, waiting } = await onLoan();
      await borrower.post(`/exchanges/${ex}/return`);
      expect((await t.prisma.exchange.findUniqueOrThrow({ where: { id: ex } })).status).toBe('ON_LOAN');
      await lender.post(`/exchanges/${ex}/return`);
      expect((await t.prisma.exchange.findUniqueOrThrow({ where: { id: ex } })).status).toBe('COMPLETED');
      expect(await listingStatus(item)).toBe('PUBLISHED');
      // The next borrower in the queue is offered it straight away.
      expect(await status(waiting)).toBe('OFFERED');
    });

    it('sends one reminder before the due date and one overdue notice', async () => {
      const { borrower, ex } = await onLoan();
      const loan = await t.prisma.loan.findUniqueOrThrow({ where: { exchangeId: ex } });
      const count = (type: string) => t.prisma.notification.count({ where: { userId: borrower.id, type } });

      await t.prisma.loan.update({ where: { id: loan.id }, data: { dueAt: new Date(Date.now() + 12 * 3_600_000) } });
      await exchanges.runMaintenance();
      await exchanges.runMaintenance();
      expect(await count('LOAN_DUE_SOON')).toBe(1);

      await t.prisma.loan.update({ where: { id: loan.id }, data: { dueAt: hoursAgo(1) } });
      await exchanges.runMaintenance();
      await exchanges.runMaintenance();
      expect(await count('LOAN_OVERDUE')).toBe(1);
      expect((await borrower.get(`/exchanges/${ex}`)).body.overdue).toBe(true);
    });
  });

  describe('ratings and reviews (2.4)', () => {
    async function completed() {
      const giver = await t.member();
      const taker = await t.member();
      const item = await t.listing(giver, 'FREE');
      const req = await request(taker, item);
      const ex = (await giver.post(`/requests/${req}/confirm`)).body.exchangeId;
      return { giver, taker, ex, finish: async () => { await giver.post(`/exchanges/${ex}/handover`); await taker.post(`/exchanges/${ex}/handover`); } };
    }

    it('allows one review per person, only after completion', async () => {
      const { giver, taker, ex, finish } = await completed();
      expect((await taker.post('/reviews', { exchangeId: ex, rating: 5 })).body.code).toBe('NOT_COMPLETED');
      await finish();
      expect((await taker.post('/reviews', { exchangeId: ex, rating: 5, comment: 'Very kind, thank you!' })).status).toBe(201);
      expect((await taker.post('/reviews', { exchangeId: ex, rating: 1 })).body.code).toBe('ALREADY_REVIEWED');
      expect((await giver.post('/reviews', { exchangeId: ex, rating: 4 })).status).toBe(201);
      const review = await t.prisma.review.findFirstOrThrow({ where: { exchangeId: ex, authorId: taker.id } });
      expect(review.subjectId).toBe(giver.id);
    });

    it('takes a finished item off the browse pages and adds it to both profiles\' history with the rating', async () => {
      const giver = await t.member();
      const buyer = await t.member();
      const item = await t.listing(giver, 'PAID', { price: 1500 });
      const title = (await t.prisma.listing.findUniqueOrThrow({ where: { id: item } })).title;
      const inBrowse = async () => ((await buyer.get(`/listings?type=PAID&q=${encodeURIComponent(title)}`)).body.items as { id: string }[]).some((l) => l.id === item);
      expect(await inBrowse()).toBe(true);

      const req = await request(buyer, item);
      const start = await buyer.post('/payments/start', { requestId: req });
      expect((await buyer.post('/payments/mock/complete', { tranId: start.body.tranId, outcome: 'success' })).status).toBeLessThan(300);
      const ex = (await t.prisma.exchange.findFirstOrThrow({ where: { listingId: item } })).id;
      expect(await inBrowse()).toBe(true); // reserved items stay visible while the handover is pending
      await giver.post(`/exchanges/${ex}/handover`);
      await buyer.post(`/exchanges/${ex}/handover`);
      expect(await inBrowse()).toBe(false);

      await buyer.post('/reviews', { exchangeId: ex, rating: 4, comment: 'Smooth sale' });
      const seller = (await buyer.get(`/users/${giver.id}`)).body;
      expect(seller.history).toEqual([
        expect.objectContaining({ id: ex, type: 'PAID', role: 'GIVER', price: 1500, listing: expect.objectContaining({ id: item }), otherMember: expect.objectContaining({ id: buyer.id }), review: expect.objectContaining({ rating: 4 }) }),
      ]);
      const bought = (await giver.get(`/users/${buyer.id}`)).body;
      expect(bought.history).toEqual([expect.objectContaining({ id: ex, role: 'RECEIVER', otherMember: expect.objectContaining({ id: giver.id }), review: null })]);
    });

    it('stops outsiders reviewing and rejects ratings outside 1–5', async () => {
      const { taker, ex, finish } = await completed();
      await finish();
      const outsider = await t.member();
      expect((await outsider.post('/reviews', { exchangeId: ex, rating: 5 })).status).toBe(403);
      expect((await taker.post('/reviews', { exchangeId: ex, rating: 6 })).status).toBe(400);
    });
  });
});
