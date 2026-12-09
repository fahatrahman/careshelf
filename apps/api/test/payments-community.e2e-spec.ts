import { PaymentsService } from '../src/modules/payments/payments.module';
import { QueueService } from '../src/modules/requests/queue.service';
import { WantedService } from '../src/modules/wanted/wanted.module';
import { hoursAgo, startApp, type Member, type TestApp } from './helpers';

/**
 * WBS Requirement 4 (payments through the demo checkout — the same code path the SSLCommerz sandbox uses after verification),
 * plus chat (3.9, 3.10), Wanted posts (3.8), search (3.4), notifications (3.11) and Admin moderation.
 */
describe('Payments and community features', () => {
  let t: TestApp;
  let payments: PaymentsService;
  beforeAll(async () => {
    t = await startApp();
    payments = t.app.get(PaymentsService);
  });
  afterAll(async () => { await t.close(); });

  const ok = (r: { status: number }) => expect(r.status).toBeLessThan(300);

  /** A seller, a paid item at ৳500, the buyer holding the offer and one more person waiting. */
  async function paidOffer() {
    const seller = await t.member();
    const buyer = await t.member();
    const waiting = await t.member();
    const item = await t.listing(seller, 'PAID', { price: 500 });
    const req = (await buyer.post('/requests', { listingId: item })).body.id as string;
    const waitingReq = (await waiting.post('/requests', { listingId: item })).body.id as string;
    return { seller, buyer, waiting, item, req, waitingReq };
  }
  const pay = async (buyer: Member, req: string) => {
    const r = await buyer.post('/payments/start', { requestId: req });
    if (r.status >= 300) throw new Error(JSON.stringify(r.body));
    return r.body.tranId as string;
  };

  describe('paid items (4.1, 4.2, 4.3)', () => {
    it('only the person whose turn it is can pay, and the seller cannot "confirm" a paid item', async () => {
      const { seller, waiting, req, waitingReq } = await paidOffer();
      expect((await waiting.post('/payments/start', { requestId: waitingReq })).body.code).toBe('NOT_YOUR_TURN');
      expect((await waiting.post('/payments/start', { requestId: req })).status).toBe(403);
      expect((await seller.post(`/requests/${req}/confirm`)).body.code).toBe('PAYMENT_CONFIRMS');
    });

    it('a successful payment approves the buyer, reserves the item and gives both sides a receipt', async () => {
      const { seller, buyer, waiting, item, req } = await paidOffer();
      const start = await buyer.post('/payments/start', { requestId: req });
      expect(start.body.mode).toBe('mock');
      ok(await buyer.post('/payments/mock/complete', { tranId: start.body.tranId, outcome: 'success' }));

      const receipt = (await buyer.get(`/payments/receipt/${start.body.tranId}`)).body;
      expect(receipt).toMatchObject({ status: 'PAID', amount: 500 });
      expect(receipt.exchangeId).toBeTruthy();
      expect((await seller.get(`/payments/receipt/${start.body.tranId}`)).status).toBe(200);
      expect((await waiting.get(`/payments/receipt/${start.body.tranId}`)).status).toBe(403);

      const ex = await t.prisma.exchange.findUniqueOrThrow({ where: { id: receipt.exchangeId } });
      expect(ex).toMatchObject({ type: 'PAID', agreedPrice: 500, status: 'AWAITING_HANDOVER' });
      expect((await t.prisma.listing.findUniqueOrThrow({ where: { id: item } })).status).toBe('RESERVED');
      expect(await t.prisma.notification.count({ where: { userId: seller.id, type: 'PAYMENT_RECEIVED' } })).toBe(1);
      expect(JSON.stringify((await buyer.get('/payments/mine')).body)).toContain(start.body.tranId);
      expect(JSON.stringify((await seller.get('/payments/mine')).body)).toContain(start.body.tranId);
    });

    it('a repeated success callback does not create a second exchange', async () => {
      const { buyer, req } = await paidOffer();
      const tranId = await pay(buyer, req);
      await payments.markPaid(tranId, { amount: 500 });
      await payments.markPaid(tranId, { amount: 500 });
      expect(await t.prisma.exchange.count({ where: { requestId: req } })).toBe(1);
      expect((await buyer.post('/payments/start', { requestId: req })).body.code).toMatch(/ALREADY_PAID|NOT_YOUR_TURN/);
    });

    it('rejects a payment whose amount does not match the price', async () => {
      const { buyer, req } = await paidOffer();
      const tranId = await pay(buyer, req);
      await expect(payments.markPaid(tranId, { amount: 1 })).rejects.toMatchObject({ code: 'AMOUNT_MISMATCH' });
      expect((await t.prisma.payment.findUniqueOrThrow({ where: { tranId } })).status).toBe('FAILED');
      expect(await t.prisma.exchange.count({ where: { requestId: req } })).toBe(0);
    });

    it('a failed or cancelled payment keeps the turn so the buyer can try again', async () => {
      const { buyer, req } = await paidOffer();
      const first = await pay(buyer, req);
      ok(await buyer.post('/payments/mock/complete', { tranId: first, outcome: 'fail' }));
      expect((await t.prisma.payment.findUniqueOrThrow({ where: { tranId: first } })).status).toBe('FAILED');
      const second = await pay(buyer, req);
      ok(await buyer.post('/payments/mock/complete', { tranId: second, outcome: 'cancel' }));
      expect((await t.prisma.payment.findUniqueOrThrow({ where: { tranId: second } })).status).toBe('CANCELLED');
      expect((await t.prisma.itemRequest.findUniqueOrThrow({ where: { id: req } })).status).toBe('OFFERED');
    });

    it('the seller can change the price before payment starts, but not after', async () => {
      const { seller, buyer, item, req } = await paidOffer();
      ok(await seller.patch(`/listings/${item}/price`, { price: 450 }));
      const tranId = await pay(buyer, req);
      expect((await t.prisma.payment.findUniqueOrThrow({ where: { tranId } })).amount).toBe(450);
      expect((await seller.patch(`/listings/${item}/price`, { price: 900 })).body.code).toBe('PAYMENT_IN_PROGRESS');
    });

    it('cannot pay after the 24-hour window', async () => {
      const { buyer, req } = await paidOffer();
      await t.prisma.itemRequest.update({ where: { id: req }, data: { offerExpiresAt: hoursAgo(0.01) } });
      expect((await buyer.post('/payments/start', { requestId: req })).body.code).toBe('OFFER_EXPIRED');
    });

    it('money that arrives after the offer closed is flagged for a refund, not turned into a sale', async () => {
      const { buyer, req, waitingReq } = await paidOffer();
      const tranId = await pay(buyer, req);
      await t.prisma.itemRequest.update({ where: { id: req }, data: { offerExpiresAt: hoursAgo(0.01) } });
      await t.app.get(QueueService).expireDueOffers();
      const p = await payments.markPaid(tranId, { amount: 500 });
      expect(p.failReason).toMatch(/refund/i);
      expect(await t.prisma.exchange.count({ where: { requestId: req } })).toBe(0);
      expect((await t.prisma.itemRequest.findUniqueOrThrow({ where: { id: waitingReq } })).status).toBe('OFFERED');
    });

    it('members cannot cancel a paid exchange themselves (an Admin handles refunds)', async () => {
      const { buyer, req } = await paidOffer();
      await payments.markPaid(await pay(buyer, req), { amount: 500 });
      const ex = await t.prisma.exchange.findFirstOrThrow({ where: { requestId: req } });
      expect((await buyer.post(`/exchanges/${ex.id}/cancel`)).body.code).toBe('PAID_EXCHANGE');
    });
  });

  describe('private chat (3.9) and offering an item in chat (3.10)', () => {
    it('keeps the conversation private to the two members', async () => {
      const owner = await t.member();
      const asker = await t.member();
      const outsider = await t.member();
      const item = await t.listing(owner, 'FREE');
      const chat = (await asker.post('/chats', { listingId: item })).body.id;
      ok(await asker.post(`/chats/${chat}/messages`, { body: 'Is this still available?' }));
      expect(JSON.stringify((await owner.get(`/chats/${chat}`)).body)).toContain('Is this still available?');
      expect((await outsider.get(`/chats/${chat}`)).status).toBeGreaterThanOrEqual(403);
      expect((await outsider.post(`/chats/${chat}/messages`, { body: 'hi' })).status).toBeGreaterThanOrEqual(403);
      // Opening the same chat again reuses it.
      expect((await asker.post('/chats', { listingId: item })).body.id).toBe(chat);
    });

    it('members can message each other directly from a profile', async () => {
      const a = await t.member();
      const b = await t.member();
      const chat = (await a.post('/chats', { otherUserId: b.id })).body.id;
      expect(chat).toBeTruthy();
      ok(await a.post(`/chats/${chat}/messages`, { body: 'Hi from your profile' }));
      expect(JSON.stringify((await b.get(`/chats/${chat}`)).body)).toContain('Hi from your profile');
      expect((await b.post('/chats', { otherUserId: a.id })).body.id).toBe(chat); // same chat from either side
      expect((await a.post('/chats', { otherUserId: a.id })).body.code).toBe('SELF_CHAT');
      expect((await a.post('/chats', { otherUserId: 'nobody' })).status).toBe(404);
      expect((await a.post('/chats', {})).status).toBe(400);
    });

    it('an owner can only message people who requested their item', async () => {
      const owner = await t.member();
      const stranger = await t.member();
      const item = await t.listing(owner, 'FREE');
      expect((await owner.post('/chats', { listingId: item, otherUserId: stranger.id })).status).toBe(403);
    });

    it('accepting an item offered in chat puts you in that item\'s queue', async () => {
      const poster = await t.member();
      const helper = await t.member();
      const post = (await poster.post('/wanted', { title: 'Need a school bag', description: 'For my younger brother, any colour is fine.', category: 'BABY_KIDS', area: 'DHAKA' })).body.id;
      const bag = await t.listing(helper, 'FREE');
      const chat = (await helper.post('/chats', { wantedPostId: post })).body.id;
      const msg = (await helper.post(`/chats/${chat}/messages`, { body: 'I have one!', offeredListingId: bag })).body.id;
      expect((await helper.post(`/chats/messages/${msg}/accept-offer`)).body.code).toBe('OWN_OFFER');
      ok(await poster.post(`/chats/messages/${msg}/accept-offer`));
      const r = await t.prisma.itemRequest.findFirstOrThrow({ where: { listingId: bag, requesterId: poster.id } });
      expect(r.status).toBe('OFFERED');
    });

    it('you cannot offer someone else\'s item', async () => {
      const poster = await t.member();
      const helper = await t.member();
      const other = await t.member();
      const post = (await poster.post('/wanted', { title: 'Need a desk lamp', description: 'For late night study sessions.', category: 'ELECTRONICS', area: 'DHAKA' })).body.id;
      const notMine = await t.listing(other, 'FREE');
      const chat = (await helper.post('/chats', { wantedPostId: post })).body.id;
      expect((await helper.post(`/chats/${chat}/messages`, { body: 'x', offeredListingId: notMine })).body.code).toBe('BAD_OFFER');
    });
  });

  describe('Wanted posts and comments (3.8)', () => {
    const newPost = (m: Member) => m.post('/wanted', { title: 'Looking for a rice cooker', description: 'Small one for a single person, working condition.', category: 'KITCHEN', area: 'DHAKA' });

    it('only verified members can post, and anyone can read', async () => {
      expect((await (await t.member({ verified: false })).post('/wanted', {})).body.code).toBe('EMAIL_NOT_VERIFIED');
      const poster = await t.member();
      const id = (await newPost(poster)).body.id;
      expect((await t.client().get(`/wanted/${id}`)).status).toBe(200);
    });

    it('comments can be deleted by their author or the poster only', async () => {
      const poster = await t.member();
      const helper = await t.member();
      const other = await t.member();
      const id = (await newPost(poster)).body.id;
      const c = (await helper.post(`/wanted/${id}/comments`, { body: 'My aunt has one she does not use.' })).body.id;
      expect((await other.del(`/wanted/comments/${c}`)).status).toBe(403);
      ok(await poster.del(`/wanted/comments/${c}`));
    });

    it('marking fulfilled closes the post and removes the comments', async () => {
      const poster = await t.member();
      const helper = await t.member();
      const id = (await newPost(poster)).body.id;
      await helper.post(`/wanted/${id}/comments`, { body: 'I can help with this.' });
      ok(await poster.post(`/wanted/${id}/fulfil`));
      expect((await t.prisma.wantedPost.findUniqueOrThrow({ where: { id } })).status).toBe('FULFILLED');
      expect(await t.prisma.wantedComment.count({ where: { postId: id } })).toBe(0);
      expect((await helper.post(`/wanted/${id}/comments`, { body: 'Too late?' })).status).toBe(404);
    });

    it('expires after 30 days without activity', async () => {
      const poster = await t.member();
      const id = (await newPost(poster)).body.id;
      await t.prisma.wantedPost.update({ where: { id }, data: { lastActivityAt: hoursAgo(31 * 24) } });
      await t.app.get(WantedService).expireInactive();
      expect((await t.prisma.wantedPost.findUniqueOrThrow({ where: { id } })).status).toBe('EXPIRED');
    });
  });

  describe('search and filters (3.4)', () => {
    it('filters by section, keyword, area and price', async () => {
      const owner = await t.member();
      const word = `zebra${Date.now()}`;
      const cheap = await t.listing(owner, 'PAID', { title: `Cheap ${word} lamp`, price: 100, area: 'GAZIPUR' });
      const dear = await t.listing(owner, 'PAID', { title: `Dear ${word} lamp`, price: 5000, area: 'GAZIPUR' });
      const free = await t.listing(owner, 'FREE', { title: `Free ${word} lamp`, area: 'NARAYANGANJ' });
      const ids = async (qs: string) => (await t.client().get(`/listings?q=${word}&${qs}`)).body.items.map((i: any) => i.id).sort();
      expect(await ids('type=PAID')).toEqual([cheap, dear].sort());
      expect(await ids('type=PAID&maxPrice=1000')).toEqual([cheap]);
      expect(await ids('area=NARAYANGANJ')).toEqual([free]);
      expect((await t.client().get(`/listings?q=${word}&type=PAID&sort=price_desc`)).body.items[0].id).toBe(dear);
    });
  });

  describe('notifications (3.11)', () => {
    it('tells the giver about a new request and the requester when it is their turn', async () => {
      const giver = await t.member();
      const taker = await t.member();
      const item = await t.listing(giver, 'FREE');
      await taker.post('/requests', { listingId: item });
      expect(await t.prisma.notification.count({ where: { userId: giver.id, type: 'NEW_REQUEST' } })).toBe(1);
      expect(await t.prisma.notification.count({ where: { userId: taker.id, type: 'OFFER_RECEIVED' } })).toBe(1);
    });
  });

  describe('Admin moderation', () => {
    async function admin() {
      const a = await t.member();
      await t.prisma.user.update({ where: { id: a.id }, data: { role: 'ADMIN' } });
      return a;
    }

    it('keeps members out of the Admin area', async () => {
      expect((await (await t.member()).get('/admin/stats')).status).toBe(403);
      expect((await t.client().get('/admin/stats')).status).toBe(401);
    });

    it('a hidden listing disappears from the public', async () => {
      const a = await admin();
      const owner = await t.member();
      const item = await t.listing(owner, 'FREE');
      ok(await a.post(`/admin/listings/${item}/hide`, { reason: 'Not allowed on CareShelf' }));
      expect((await t.client().get(`/listings/${item}`)).status).toBe(404);
      ok(await a.post(`/admin/listings/${item}/restore`, {}));
      expect((await t.client().get(`/listings/${item}`)).status).toBe(200);
    });

    it('suspending a member signs them out and passes their offer to the next person', async () => {
      const a = await admin();
      const giver = await t.member();
      const bad = await t.member();
      const next = await t.member();
      const item = await t.listing(giver, 'FREE');
      await bad.post('/requests', { listingId: item });
      const nextReq = (await next.post('/requests', { listingId: item })).body.id;
      ok(await a.post(`/admin/users/${bad.id}/suspend`, { reason: 'Repeated no-shows' }));
      expect((await bad.get('/auth/me')).body.user).toBeNull();
      expect((await t.client().post('/auth/sign-in', { email: bad.email, password: bad.password })).body.code).toBe('ACCOUNT_SUSPENDED');
      expect((await t.prisma.itemRequest.findUniqueOrThrow({ where: { id: nextReq } })).status).toBe('OFFERED');
      expect(await t.prisma.auditLog.count({ where: { action: 'USER_SUSPENDED', targetId: bad.id } })).toBe(1);
    });

    it('cannot reactivate a deleted account', async () => {
      const a = await admin();
      const m = await t.member();
      await m.post('/auth/delete-account', { password: m.password });
      expect((await a.post(`/admin/users/${m.id}/reactivate`)).body.code).toBe('ACCOUNT_DELETED');
    });
  });
});
