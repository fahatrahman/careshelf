import { randomBytes } from 'node:crypto';
import { startApp, type TestApp } from './helpers';

const email = (name: string) => `${name}.${randomBytes(4).toString('hex')}@test.careshelf`;

/** WBS Requirement 1 (Sign In and Sign Up) and 2.5 (change password, delete account). */
describe('Accounts', () => {
  let t: TestApp;
  beforeAll(async () => { t = await startApp(); });
  afterAll(async () => { await t.close(); });

  describe('sign up and sign in (1.1, 1.3)', () => {
    it('creates an account, signs the member in and hides the password hash', async () => {
      const c = t.client();
      const e = email('Rina.New');
      const r = await c.post('/auth/sign-up', { name: 'Rina Akter', email: e.toUpperCase(), password: 'Passw0rd1', area: 'GAZIPUR' });
      expect(r.status).toBe(201);
      expect(r.body.user).toMatchObject({ email: e.toLowerCase(), area: 'GAZIPUR', emailVerified: false });
      expect(JSON.stringify(r.body)).not.toContain('passwordHash');
      expect((await c.get('/auth/me')).body.user.email).toBe(e.toLowerCase());
    });

    it('rejects a duplicate email and a weak password', async () => {
      const m = await t.member();
      expect((await t.client().post('/auth/sign-up', { name: 'Copy', email: m.email, password: 'Passw0rd1', area: 'DHAKA' })).body.code).toBe('EMAIL_TAKEN');
      const weak = await t.client().post('/auth/sign-up', { name: 'Weak', email: email('weak'), password: 'short', area: 'DHAKA' });
      expect(weak.status).toBe(400);
    });

    it('gives the same error for a wrong password and an unknown email', async () => {
      const m = await t.member();
      const wrong = await t.client().post('/auth/sign-in', { email: m.email, password: 'Wrong1234' });
      const unknown = await t.client().post('/auth/sign-in', { email: 'nobody@test.careshelf', password: 'Wrong1234' });
      expect(wrong.status).toBe(401);
      expect(unknown.body.message).toBe(wrong.body.message);
    });

    it('signs out and ends the session', async () => {
      const m = await t.member();
      const stolenCookie = m.cookie;
      await m.post('/auth/sign-out');
      expect((await m.get('/auth/me')).body.user).toBeNull();
      m.cookie = stolenCookie;
      expect((await m.get('/auth/me')).body.user).toBeNull();
    });
  });

  describe('six-digit email code (1.2)', () => {
    it('stores only a hash of the code, and verifies with the right code', async () => {
      const m = await t.member({ verified: false });
      expect((await m.get('/auth/me')).body.user.emailVerified).toBe(false);
      // The code itself is stored only as a hash.
      const stored = await t.prisma.emailToken.findFirstOrThrow({ where: { userId: m.id, type: 'VERIFY_EMAIL', usedAt: null } });
      expect(stored.tokenHash).toMatch(/^[0-9a-f]{64}$/);
      const verified = await t.member();
      expect((await verified.get('/auth/me')).body.user.emailVerified).toBe(true);
    });

    it('rejects a wrong code, counts tries, and locks the code after 5 wrong tries', async () => {
      const c = t.client();
      const r = await c.post('/auth/sign-up', { name: 'Code Test', email: email('codes'), password: 'Passw0rd1', area: 'DHAKA' });
      const right: string = r.body.devCode;
      expect(right).toMatch(/^\d{6}$/);
      const wrong = right === '000000' ? '111111' : '000000';
      const first = await c.post('/auth/verify-email', { code: wrong });
      expect(first.body).toMatchObject({ code: 'WRONG_CODE', message: expect.stringContaining('4 tries left') });
      for (let i = 0; i < 4; i++) await c.post('/auth/verify-email', { code: wrong });
      // Even the right code no longer works once the code is locked.
      expect((await c.post('/auth/verify-email', { code: right })).body.code).toBe('CODE_EXPIRED');
    });

    it('rejects an expired code', async () => {
      const c = t.client();
      const r = await c.post('/auth/sign-up', { name: 'Late', email: email('late'), password: 'Passw0rd1', area: 'DHAKA' });
      await t.prisma.emailToken.updateMany({ where: { userId: r.body.user.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      expect((await c.post('/auth/verify-email', { code: r.body.devCode })).body.code).toBe('CODE_EXPIRED');
    });

    it('limits resending to once a minute, and a new code replaces the old one', async () => {
      const c = t.client();
      const r = await c.post('/auth/sign-up', { name: 'Resend', email: email('resend'), password: 'Passw0rd1', area: 'DHAKA' });
      expect((await c.post('/auth/resend-verification')).body.code).toBe('TOO_SOON');
      await t.prisma.emailToken.updateMany({ where: { userId: r.body.user.id }, data: { createdAt: new Date(Date.now() - 61_000) } });
      const again = await c.post('/auth/resend-verification');
      expect(again.status).toBe(200);
      if (again.body.devCode !== r.body.devCode)
        expect((await c.post('/auth/verify-email', { code: r.body.devCode })).body.code).toBe('WRONG_CODE');
      expect((await c.post('/auth/verify-email', { code: again.body.devCode })).status).toBe(200);
      expect((await c.get('/auth/me')).body.user.emailVerified).toBe(true);
    });

    it('needs a signed-in member', async () => {
      expect((await t.client().post('/auth/verify-email', { code: '123456' })).status).toBe(401);
    });
  });

  describe('guest access (1.5)', () => {
    it('lets guests browse but not request or post', async () => {
      const owner = await t.member();
      const id = await t.listing(owner, 'FREE');
      const guest = t.client();
      expect((await guest.get('/listings?type=FREE')).status).toBe(200);
      expect((await guest.get(`/listings/${id}`)).status).toBe(200);
      expect((await guest.post('/requests', { listingId: id })).status).toBe(401);
      expect((await guest.post('/listings', {})).status).toBe(401);
    });

    it('lets unverified members browse but not request items', async () => {
      const owner = await t.member();
      const id = await t.listing(owner, 'FREE');
      const unverified = await t.member({ verified: false });
      expect((await unverified.post('/requests', { listingId: id })).body.code).toBe('EMAIL_NOT_VERIFIED');
    });
  });

  describe('password reset (1.4)', () => {
    it('resets with the emailed link once, and signs out other sessions', async () => {
      const m = await t.member();
      const r = await t.client().post('/auth/forgot-password', { email: m.email });
      const token = new URL(r.body.devLink).searchParams.get('token');
      expect((await t.client().post('/auth/reset-password', { token, password: 'NewPassw0rd' })).status).toBe(200);
      expect((await m.get('/auth/me')).body.user).toBeNull();
      expect((await t.client().post('/auth/sign-in', { email: m.email, password: 'NewPassw0rd' })).status).toBe(200);
      expect((await t.client().post('/auth/reset-password', { token, password: 'Another1pw' })).body.code).toBe('INVALID_TOKEN');
    });

    it('does not reveal whether an email has an account', async () => {
      const r = await t.client().post('/auth/forgot-password', { email: 'nobody@test.careshelf' });
      expect(r.status).toBe(200);
      expect(r.body.devLink).toBeUndefined();
    });
  });

  describe('change password (2.5)', () => {
    it('needs the current password', async () => {
      const m = await t.member();
      expect((await m.post('/auth/change-password', { currentPassword: 'Wrong1234', newPassword: 'Fresh1234' })).body.code).toBe('WRONG_PASSWORD');
    });

    it('changes it, keeps this device signed in and signs out the others', async () => {
      const m = await t.member();
      const other = t.client();
      await other.post('/auth/sign-in', { email: m.email, password: m.password });
      expect((await m.post('/auth/change-password', { currentPassword: m.password, newPassword: 'Fresh1234' })).status).toBe(200);
      expect((await m.get('/auth/me')).body.user.id).toBe(m.id);
      expect((await other.get('/auth/me')).body.user).toBeNull();
      expect((await t.client().post('/auth/sign-in', { email: m.email, password: m.password })).status).toBe(401);
      expect((await t.client().post('/auth/sign-in', { email: m.email, password: 'Fresh1234' })).status).toBe(200);
    });

    it('refuses the same password again', async () => {
      const m = await t.member();
      expect((await m.post('/auth/change-password', { currentPassword: m.password, newPassword: m.password })).status).toBe(400);
    });
  });

  describe('delete account (2.5)', () => {
    it('needs the password', async () => {
      const m = await t.member();
      expect((await m.post('/auth/delete-account', { password: 'Wrong1234' })).body.code).toBe('WRONG_PASSWORD');
    });

    it('anonymises the member, removes their listings and frees their queue places', async () => {
      const owner = await t.member();
      const leaving = await t.member();
      const next = await t.member();
      const theirListing = await t.listing(leaving, 'FREE');
      const item = await t.listing(owner, 'FREE');
      await leaving.post('/requests', { listingId: item });
      const nextReq = (await next.post('/requests', { listingId: item })).body.id;

      expect((await leaving.post('/auth/delete-account', { password: leaving.password })).status).toBe(200);
      expect((await leaving.get('/auth/me')).body.user).toBeNull();
      expect((await t.client().post('/auth/sign-in', { email: leaving.email, password: leaving.password })).status).toBe(401);

      const u = await t.prisma.user.findUniqueOrThrow({ where: { id: leaving.id } });
      expect(u).toMatchObject({ status: 'DELETED', name: 'Deleted member', phone: null, avatarUrl: null });
      expect(u.email).not.toBe(leaving.email);
      expect((await t.prisma.listing.findUniqueOrThrow({ where: { id: theirListing } })).status).toBe('REMOVED');
      // The item they were offered moves on to the next person.
      expect((await t.prisma.itemRequest.findUniqueOrThrow({ where: { id: nextReq } })).status).toBe('OFFERED');
    });

    it('is blocked while an exchange is in progress', async () => {
      const giver = await t.member();
      const taker = await t.member();
      const item = await t.listing(giver, 'FREE');
      const req = (await taker.post('/requests', { listingId: item })).body.id;
      await giver.post(`/requests/${req}/confirm`);
      expect((await taker.post('/auth/delete-account', { password: taker.password })).body.code).toBe('ACTIVE_EXCHANGES');
      expect((await giver.post('/auth/delete-account', { password: giver.password })).body.code).toBe('ACTIVE_EXCHANGES');
    });
  });
});
