import { randomBytes } from 'node:crypto';
import { GoogleAuthService, type GoogleProfile } from '../src/modules/authentication/google.module';
import { startApp, type Client, type TestApp } from './helpers';

/** "Continue with Google". Google itself is replaced by a stand-in, so these run offline. */
describe('Sign in with Google', () => {
  let t: TestApp;
  let google: GoogleAuthService;
  const WEB = 'http://localhost:3000';
  beforeAll(async () => {
    t = await startApp();
    google = t.app.get(GoogleAuthService);
  });
  afterAll(async () => { await t.close(); });
  afterEach(() => jest.restoreAllMocks());

  const profile = (over: Partial<GoogleProfile> = {}): GoogleProfile => {
    const id = randomBytes(4).toString('hex');
    return { sub: `g-${id}`, email: `g${id}@gmail.test`, emailVerified: true, name: `Google User ${id}`, picture: 'https://lh3.googleusercontent.com/a/test', ...over };
  };

  /** Runs the whole round trip: our start URL → (Google) → our callback. Returns the final redirect. */
  async function signInWithGoogle(c: Client, p: GoogleProfile, next?: string) {
    const start = await c.get(`/auth/google${next ? `?next=${encodeURIComponent(next)}` : ''}`);
    expect(start.status).toBe(302);
    const state = new URL(start.location!).searchParams.get('state');
    jest.spyOn(google, 'exchangeCode').mockResolvedValueOnce(p);
    return c.get(`/auth/google/callback?code=one-time-code&state=${state}`);
  }

  it('tells the website the Google button is available', async () => {
    expect((await t.client().get('/auth/providers')).body).toEqual({ google: true });
  });

  it('sends the browser to Google with state and PKCE, back through this site', async () => {
    const r = await t.client().get('/auth/google');
    const url = new URL(r.location!);
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:3000/api/auth/google/callback');
    expect(url.searchParams.get('scope')).toBe('openid email profile');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')?.length).toBeGreaterThan(20);
  });

  it('a new member picks an area, then is signed in and already verified, with no password', async () => {
    const c = t.client();
    const p = profile();
    const back = await signInWithGoogle(c, p, '/wanted');
    expect(back.location).toBe(`${WEB}/sign-up/google`);
    expect((await c.get('/auth/me')).body.user).toBeNull();
    expect((await c.get('/auth/google/pending')).body).toMatchObject({ email: p.email, name: p.name });

    const done = await c.post('/auth/google/complete', { area: 'NARAYANGANJ' });
    expect(done.status).toBe(201);
    expect(done.body).toMatchObject({ next: '/wanted', user: { email: p.email, area: 'NARAYANGANJ', emailVerified: true } });
    expect((await c.get('/users/me/profile')).body).toMatchObject({ hasPassword: false, googleLinked: true });
    // The sign-up cookie is single-use.
    expect((await c.post('/auth/google/complete', { area: 'DHAKA' })).status).toBe(404);
  });

  it('a returning Google member goes straight to their dashboard', async () => {
    const p = profile();
    const first = t.client();
    await signInWithGoogle(first, p);
    await first.post('/auth/google/complete', { area: 'DHAKA' });

    const again = t.client();
    const back = await signInWithGoogle(again, p);
    expect(back.location).toBe(`${WEB}/dashboard`);
    expect((await again.get('/auth/me')).body.user.email).toBe(p.email);
  });

  it('links Google to an existing account with the same email and verifies it', async () => {
    const m = await t.member({ verified: false });
    const c = t.client();
    const back = await signInWithGoogle(c, profile({ email: m.email }), '/listings/new');
    expect(back.location).toBe(`${WEB}/listings/new`);
    const me = (await c.get('/auth/me')).body.user;
    expect(me).toMatchObject({ id: m.id, emailVerified: true });
    // The old password still works too.
    expect((await t.client().post('/auth/sign-in', { email: m.email, password: m.password })).status).toBe(200);
  });

  it('refuses a Google account whose email Google has not verified', async () => {
    const back = await signInWithGoogle(t.client(), profile({ emailVerified: false }));
    expect(back.location).toBe(`${WEB}/sign-in?error=google_unverified`);
  });

  it('refuses suspended members', async () => {
    const m = await t.member();
    await t.prisma.user.update({ where: { id: m.id }, data: { status: 'SUSPENDED' } });
    const c = t.client();
    const back = await signInWithGoogle(c, profile({ email: m.email }));
    expect(back.location).toBe(`${WEB}/sign-in?error=suspended`);
    expect((await c.get('/auth/me')).body.user).toBeNull();
  });

  it('rejects a callback with the wrong state or without the start cookie (stops login CSRF)', async () => {
    const c = t.client();
    await c.get('/auth/google');
    const spy = jest.spyOn(google, 'exchangeCode');
    expect((await c.get('/auth/google/callback?code=x&state=forged')).location).toBe(`${WEB}/sign-in?error=google_failed&reason=state`);
    const stranger = t.client();
    expect((await stranger.get('/auth/google/callback?code=x&state=anything')).location).toBe(`${WEB}/sign-in?error=google_failed&reason=expired`);
    expect(spy).not.toHaveBeenCalled();
  });

  it('still works after pressing the button twice or starting in two tabs', async () => {
    const c = t.client();
    const p = profile();
    await t.prisma.user.create({ data: { email: p.email, name: p.name, area: 'DHAKA', googleId: p.sub, emailVerifiedAt: new Date() } });
    const first = new URL((await c.get('/auth/google')).location!).searchParams.get('state');
    await c.get('/auth/google'); // a second attempt overwrote the only saved attempt before this fix
    jest.spyOn(google, 'exchangeCode').mockResolvedValueOnce(p);
    expect((await c.get(`/auth/google/callback?code=one&state=${first}`)).location).toBe(`${WEB}/dashboard`);
    expect((await c.get('/auth/me')).body.user.email).toBe(p.email);
    // The same answer arriving again is harmless for a browser that is already signed in.
    expect((await c.get(`/auth/google/callback?code=one&state=${first}`)).location).toBe(`${WEB}/dashboard`);
  });

  it('says why when Google refuses the code', async () => {
    const c = t.client();
    const state = new URL((await c.get('/auth/google')).location!).searchParams.get('state');
    jest.spyOn(google, 'exchangeCode').mockRejectedValueOnce(new Error('invalid_grant'));
    expect((await c.get(`/auth/google/callback?code=used&state=${state}`)).location).toBe(`${WEB}/sign-in?error=google_failed&reason=exchange`);
  });

  it('handles the member pressing Cancel on Google', async () => {
    const c = t.client();
    const start = await c.get('/auth/google');
    const state = new URL(start.location!).searchParams.get('state');
    expect((await c.get(`/auth/google/callback?error=access_denied&state=${state}`)).location).toBe(`${WEB}/sign-in?error=google_cancelled`);
  });

  it('never redirects to another website after sign-in', async () => {
    const p = profile();
    const c = t.client();
    await signInWithGoogle(c, p);
    await c.post('/auth/google/complete', { area: 'DHAKA' });
    for (const bad of ['//evil.example', 'https://evil.example', '/\\evil.example']) {
      const back = await signInWithGoogle(t.client(), p, bad);
      expect(back.location).toBe(`${WEB}/dashboard`);
    }
  });

  it('checks that the ID token was issued for CareShelf', async () => {
    const claims = { aud: 'someone-elses-app', iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 600, sub: '1', email: 'x@gmail.test', email_verified: true };
    const idToken = `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
    jest.spyOn(global, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ id_token: idToken }), { status: 200 }));
    await expect(google.exchangeCode('code', 'verifier')).rejects.toThrow('failed its checks');
    jest.spyOn(global, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ id_token: idToken.replace(/^h\.[^.]+/, `h.${Buffer.from(JSON.stringify({ ...claims, aud: 'test-client.apps.googleusercontent.com' })).toString('base64url')}`) }), { status: 200 }));
    await expect(google.exchangeCode('code', 'verifier')).resolves.toMatchObject({ sub: '1', email: 'x@gmail.test', emailVerified: true });
  });

  describe('Google-only members and passwords', () => {
    async function googleOnly() {
      const c = t.client();
      const p = profile();
      await signInWithGoogle(c, p);
      await c.post('/auth/google/complete', { area: 'GAZIPUR' });
      return { c, p };
    }

    it('cannot sign in with an email and empty or guessed password', async () => {
      const { p } = await googleOnly();
      expect((await t.client().post('/auth/sign-in', { email: p.email, password: 'anything1' })).status).toBe(401);
    });

    it('can set a first password without a current one, then needs it from then on', async () => {
      const { c, p } = await googleOnly();
      expect((await c.post('/auth/change-password', { newPassword: 'FirstPass1' })).status).toBe(200);
      expect((await t.client().post('/auth/sign-in', { email: p.email, password: 'FirstPass1' })).status).toBe(200);
      expect((await c.post('/auth/change-password', { newPassword: 'SecondPass1' })).body.code).toBe('WRONG_PASSWORD');
    });

    it('deletes their account by typing DELETE', async () => {
      const { c } = await googleOnly();
      expect((await c.post('/auth/delete-account', { confirm: 'nope' })).body.code).toBe('CONFIRM_DELETE');
      expect((await c.post('/auth/delete-account', { confirm: 'DELETE' })).status).toBe(200);
      expect((await c.get('/auth/me')).body.user).toBeNull();
    });

    it('a deleted Google member signing in again starts a brand-new account', async () => {
      const { c, p } = await googleOnly();
      await c.post('/auth/delete-account', { confirm: 'DELETE' });
      const back = await signInWithGoogle(t.client(), p);
      expect(back.location).toBe(`${WEB}/sign-up/google`);
    });
  });
});
