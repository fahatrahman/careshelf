import {
  CanActivate, ExecutionContext, Injectable, SetMetadata, UseGuards, applyDecorators, createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { env, isProduction } from '../configuration/env';
import { PrismaService } from '../database/prisma.service';
import { AppError } from './errors';

export const SESSION_COOKIE = 'cs_session';
export const SESSION_DAYS = 14;

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'MEMBER' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED';
  emailVerifiedAt: Date | null;
  area: string;
  avatarUrl: string | null;
}
export type AuthedRequest = Request & { user?: AuthUser; sessionId?: string; requestId?: string };

export const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

export function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    path: '/',
    maxAge: SESSION_DAYS * 86400000,
  });
}
export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

/** Loads the signed-in user (if any) from the session cookie. */
@Injectable()
export class SessionLoader {
  constructor(private readonly prisma: PrismaService) {}
  async load(token: string | undefined) {
    if (!token) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: { select: { id: true, email: true, name: true, role: true, status: true, emailVerifiedAt: true, area: true, avatarUrl: true } } },
    });
    if (!session || session.expiresAt < new Date()) return null;
    return { sessionId: session.id, user: session.user as AuthUser };
  }
}

type Requirement = 'signed-in' | 'verified' | 'admin';
const AUTH_KEY = 'careshelf:auth';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly sessions: SessionLoader) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const loaded = await this.sessions.load(req.cookies?.[SESSION_COOKIE]);
    if (loaded) {
      req.user = loaded.user;
      req.sessionId = loaded.sessionId;
    }
    const need = this.reflector.getAllAndOverride<Requirement | undefined>(AUTH_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!need) return true;
    if (!req.user) throw new AppError('UNAUTHENTICATED', 'Please sign in to continue', 401);
    if (req.user.status === 'SUSPENDED') throw new AppError('ACCOUNT_SUSPENDED', 'Your account is suspended. Contact support.', 403);
    if (need === 'verified' && !req.user.emailVerifiedAt)
      throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first', 403);
    if (need === 'admin' && req.user.role !== 'ADMIN') throw new AppError('FORBIDDEN', 'Admins only', 403);
    return true;
  }
}

/** Requires a signed-in, active account. `verified` also requires email verification; `admin` requires the Admin role. */
export const Auth = (need: Requirement = 'signed-in') => applyDecorators(SetMetadata(AUTH_KEY, need), UseGuards(AuthGuard));
/** Loads the user if signed in, without requiring it. */
export const OptionalAuth = () => UseGuards(AuthGuard);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AuthedRequest>().user);

/* ---- Short-lived signed tokens (WebSocket connection, Google sign-in cookies) ---- */
/** Signs a small JSON payload with the session secret. `purpose` stops one kind of token being used as another. */
export function signPayload(purpose: string, data: Record<string, unknown>, ttlSeconds: number) {
  const payload = Buffer.from(JSON.stringify({ ...data, purpose, exp: Math.floor(Date.now() / 1000) + ttlSeconds })).toString('base64url');
  const sig = createHmac('sha256', env.SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
/** Returns the payload if the signature is valid, the purpose matches and it has not expired. */
export function verifyPayload<T = Record<string, unknown>>(purpose: string, token: string | undefined): T | null {
  const [payload, sig] = (token ?? '').split('.');
  if (!payload || !sig) return null;
  const expected = createHmac('sha256', env.SESSION_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.purpose === purpose && data.exp > Date.now() / 1000 ? (data as T) : null;
  } catch {
    return null;
  }
}
export const signSocketToken = (userId: string, ttlSeconds = 300) => signPayload('socket', { sub: userId }, ttlSeconds);
export const verifySocketToken = (token: string): string | null => verifyPayload<{ sub: string }>('socket', token)?.sub ?? null;

/** Starts a new signed-in session and returns its cookie token. */
export async function startSession(prisma: PrismaService, userId: string) {
  const token = newToken();
  await prisma.session.create({ data: { userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + SESSION_DAYS * 86400000) } });
  return token;
}
