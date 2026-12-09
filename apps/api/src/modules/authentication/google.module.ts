import { Body, Controller, Get, HttpCode, Injectable, Logger, Module, Post, Query, Req, Res } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { googleCompleteSchema } from '@careshelf/contracts';
import { newToken, SESSION_COOKIE, SessionLoader, setSessionCookie, signPayload, startSession, verifyPayload } from '../../common/auth';
import { AppError, Conflict } from '../../common/errors';
import { ZodPipe } from '../../common/zod.pipe';
import { env, googleEnabled, isProduction } from '../../configuration/env';
import { PrismaService } from '../../database/prisma.service';
import { publicSelf } from './authentication.module';

const FLOW_COOKIE = 'cs_google_flow';
const NEW_COOKIE = 'cs_google_new';
const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

export interface GoogleProfile { sub: string; email: string; emailVerified: boolean; name: string; picture?: string }
type Flow = { state: string; verifier: string; next: string; at: number };
/** Up to a few sign-ins in progress at once (double click, second tab, Back and try again), each valid for 10 minutes. */
type Flows = { flows: Flow[] };
const FLOW_TTL_MS = 600_000;
type Pending = { sub: string; email: string; name: string; picture?: string; next: string };

const cookieOptions = (maxAgeMs: number) => ({ httpOnly: true, sameSite: 'lax' as const, secure: isProduction, path: '/', maxAge: maxAgeMs });
/** Only same-site paths, never "//evil.com" or a full URL. */
const safeNext = (next: unknown) => (typeof next === 'string' && /^\/(?![/\\])/.test(next) ? next.slice(0, 300) : '');
const redirectUri = () => `${env.PUBLIC_API_URL}/auth/google/callback`;

/**
 * "Continue with Google" (OpenID Connect, authorization-code flow with PKCE).
 * The browser goes to Google and back through this site's /api, so the session cookie stays first-party.
 * Google has already verified the email, so these members skip the six-digit code.
 */
@Injectable()
export class GoogleAuthService {
  private readonly logger = new Logger('Google');
  constructor(private readonly prisma: PrismaService) {}

  authorizeUrl(state: string, verifier: string) {
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const q = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri(), response_type: 'code', scope: 'openid email profile',
      state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account',
    });
    return `${AUTHORIZE_URL}?${q}`;
  }

  /**
   * Swaps the one-time code for the member's Google profile. The ID token comes straight from Google over HTTPS
   * in exchange for our client secret, so its signature does not need checking again (OpenID Connect Core 3.1.3.7).
   */
  async exchangeCode(code: string, verifier: string): Promise<GoogleProfile> {
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code, code_verifier: verifier, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri(), grant_type: 'authorization_code',
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      let code = 'http_' + res.status;
      try { code = String(JSON.parse(text).error ?? code); } catch {}
      throw Object.assign(new Error(`Google token exchange failed: ${res.status} ${text}`), { googleError: code.replace(/[^a-z_0-9]/gi, '').slice(0, 40) });
    }
    const { id_token } = (await res.json()) as { id_token?: string };
    const claims = JSON.parse(Buffer.from(String(id_token).split('.')[1] ?? '', 'base64url').toString());
    if (claims.aud !== env.GOOGLE_CLIENT_ID || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) || claims.exp * 1000 < Date.now())
      throw new Error('Google ID token failed its checks');
    return { sub: String(claims.sub), email: String(claims.email ?? '').toLowerCase(), emailVerified: claims.email_verified === true, name: claims.name || claims.email, picture: claims.picture };
  }

  /** Finds or links the account. Returns the user, or null when this is a new member who still has to pick an area. */
  async resolve(p: GoogleProfile) {
    if (!p.emailVerified || !p.email) throw new AppError('GOOGLE_EMAIL_UNVERIFIED', 'Your Google email is not verified', 400);
    const byGoogle = await this.prisma.user.findUnique({ where: { googleId: p.sub } });
    if (byGoogle) return byGoogle;
    const byEmail = await this.prisma.user.findUnique({ where: { email: p.email } });
    if (!byEmail) return null;
    // Same verified email: link the Google account to the existing CareShelf account.
    return this.prisma.user.update({
      where: { id: byEmail.id },
      data: { googleId: p.sub, emailVerifiedAt: byEmail.emailVerifiedAt ?? new Date(), avatarUrl: byEmail.avatarUrl ?? p.picture },
    });
  }

  async createMember(p: Pending, area: (typeof googleCompleteSchema)['_output']['area']) {
    if (await this.prisma.user.findFirst({ where: { OR: [{ email: p.email }, { googleId: p.sub }] } }))
      throw Conflict('EMAIL_TAKEN', 'An account with this email already exists. Try signing in.');
    return this.prisma.user.create({
      data: { email: p.email, name: p.name.slice(0, 80), area, googleId: p.sub, emailVerifiedAt: new Date(), avatarUrl: p.picture?.slice(0, 500), passwordHash: null },
    });
  }

  fail(e: unknown) {
    this.logger.warn(`Google sign-in failed: ${(e as Error).message}`.slice(0, 500));
  }
}

@Controller('auth')
export class GoogleAuthController {
  constructor(private readonly google: GoogleAuthService, private readonly prisma: PrismaService) {}

  /** Tells the website which sign-in buttons to show. */
  @Get('providers')
  providers() {
    return { google: googleEnabled };
  }

  private readFlows(req: Request): Flow[] {
    const now = Date.now();
    return (verifyPayload<Flows>('google-flow', req.cookies?.[FLOW_COOKIE])?.flows ?? []).filter((f) => now - f.at < FLOW_TTL_MS);
  }
  private writeFlows(res: Response, flows: Flow[]) {
    if (!flows.length) return res.clearCookie(FLOW_COOKIE, { path: '/' });
    res.cookie(FLOW_COOKIE, signPayload('google-flow', { flows }, FLOW_TTL_MS / 1000), cookieOptions(FLOW_TTL_MS));
  }

  @Get('google')
  start(@Query('next') next: string | undefined, @Req() req: Request, @Res() res: Response) {
    if (!googleEnabled) return res.redirect(`${env.WEB_URL}/sign-in?error=google_off`);
    const flow: Flow = { state: newToken(), verifier: newToken(), next: safeNext(next), at: Date.now() };
    this.writeFlows(res, [...this.readFlows(req), flow].slice(-3));
    return res.redirect(this.google.authorizeUrl(flow.state, flow.verifier));
  }

  @Get('google/callback')
  async callback(@Query() q: Record<string, string>, @Req() req: Request, @Res() res: Response) {
    // `reason` is a short code shown in the error message, so a failure can be traced without server logs.
    const back = (error: string, reason?: string) => res.redirect(`${env.WEB_URL}/sign-in?error=${error}${reason ? `&reason=${reason}` : ''}`);
    const flows = this.readFlows(req);
    const flow = flows.find((f) => f.state === q.state);
    this.writeFlows(res, flows.filter((f) => f !== flow));
    if (q.error) return q.error === 'access_denied' ? back('google_cancelled') : (this.google.fail(new Error(`Google returned ${q.error}`)), back('google_failed', 'google'));
    if (!q.code) return back('google_failed', 'nocode');
    if (!flow) {
      this.google.fail(new Error(`No matching sign-in in progress (${flows.length} pending, cookie ${req.cookies?.[FLOW_COOKIE] ? 'present' : 'missing'})`));
      // The same Google answer can arrive twice; if the first one already signed this browser in, just carry on.
      const signedIn = await new SessionLoader(this.prisma).load(req.cookies?.[SESSION_COOKIE]);
      if (signedIn?.user.status === 'ACTIVE') return res.redirect(`${env.WEB_URL}${signedIn.user.role === 'ADMIN' ? '/admin/dashboard' : '/dashboard'}`);
      return back('google_failed', req.cookies?.[FLOW_COOKIE] ? 'state' : 'expired');
    }
    let profile: GoogleProfile;
    try {
      profile = await this.google.exchangeCode(q.code, flow.verifier);
    } catch (e) {
      this.google.fail(e);
      const signedIn = await new SessionLoader(this.prisma).load(req.cookies?.[SESSION_COOKIE]);
      if (signedIn?.user.status === 'ACTIVE') return res.redirect(`${env.WEB_URL}${flow.next || '/dashboard'}`);
      // Google's own error word (e.g. invalid_client, invalid_grant, redirect_uri_mismatch) pinpoints the cause.
      const detail = (e as { googleError?: string }).googleError;
      return back('google_failed', detail ? `exchange-${detail}` : 'exchange');
    }
    try {
      const user = await this.google.resolve(profile);
      if (!user) {
        const pending: Pending = { sub: profile.sub, email: profile.email, name: profile.name, picture: profile.picture, next: flow.next };
        res.cookie(NEW_COOKIE, signPayload('google-new', pending, 900), cookieOptions(900_000));
        return res.redirect(`${env.WEB_URL}/sign-up/google`);
      }
      if (user.status !== 'ACTIVE') return (user.status === 'SUSPENDED' ? back('suspended') : back('google_failed', 'status'));
      setSessionCookie(res, await startSession(this.prisma, user.id));
      return res.redirect(`${env.WEB_URL}${flow.next || (user.role === 'ADMIN' ? '/admin/dashboard' : '/dashboard')}`);
    } catch (e) {
      this.google.fail(e);
      return e instanceof AppError && e.code === 'GOOGLE_EMAIL_UNVERIFIED' ? back('google_unverified') : back('google_failed', 'account');
    }
  }

  /** The new member's Google name and email, for the "pick your area" step. */
  @Get('google/pending')
  pending(@Req() req: Request) {
    const p = verifyPayload<Pending>('google-new', req.cookies?.[NEW_COOKIE]);
    if (!p) throw new AppError('NO_GOOGLE_SIGNUP', 'Your Google sign-up expired. Please try again.', 404);
    return { email: p.email, name: p.name, picture: p.picture ?? null };
  }

  @Post('google/complete')
  @HttpCode(201)
  async complete(@Body(new ZodPipe(googleCompleteSchema)) body: { area: 'DHAKA' | 'GAZIPUR' | 'NARAYANGANJ' }, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const p = verifyPayload<Pending>('google-new', req.cookies?.[NEW_COOKIE]);
    if (!p) throw new AppError('NO_GOOGLE_SIGNUP', 'Your Google sign-up expired. Please try again.', 404);
    const user = await this.google.createMember(p, body.area);
    res.clearCookie(NEW_COOKIE, { path: '/' });
    setSessionCookie(res, await startSession(this.prisma, user.id));
    return { user: publicSelf(user), next: p.next || '/dashboard' };
  }
}

@Module({ controllers: [GoogleAuthController], providers: [GoogleAuthService] })
export class GoogleAuthModule {}
