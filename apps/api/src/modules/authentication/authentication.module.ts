import { Body, Controller, Get, HttpCode, Injectable, Module, Post, Req, Res } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import type { Response } from 'express';
import {
  changePasswordSchema, deleteAccountSchema, forgotPasswordSchema, resetPasswordSchema, signInSchema, signUpSchema, verifyEmailSchema,
} from '@careshelf/contracts';
import type { SignInInput, SignUpInput } from '@careshelf/contracts';
import { hashPassword, verifyPassword } from '@careshelf/database';
import {
  Auth, AuthUser, AuthedRequest, CurrentUser, OptionalAuth, clearSessionCookie, newToken, setSessionCookie, sha256, startSession,
} from '../../common/auth';
import { AppError, BadRequest, Conflict } from '../../common/errors';
import { days, fromNow, hours } from '../../common/time';
import { ZodPipe } from '../../common/zod.pipe';
import { env, isProduction } from '../../configuration/env';
import { PrismaService } from '../../database/prisma.service';
import { EmailService } from '../../integrations/email/email.service';
import { QueueService } from '../requests/queue.service';
import { RequestsModule } from '../requests/requests.module';

const CODE_MINUTES = 15;
const CODE_MAX_ATTEMPTS = 5;
const codeHash = (userId: string, code: string) => sha256(`${userId}:${code}`);

type TokenType = 'VERIFY_EMAIL' | 'RESET_PASSWORD';

@Injectable()
export class AuthenticationService {
  constructor(private readonly prisma: PrismaService, private readonly email: EmailService, private readonly queue: QueueService) {}

  /** Emails a new six-digit verification code. Returns the code only when email is off (demo mode), so the owner can still verify. */
  private async issueCode(user: { id: string; email: string; name: string }) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.emailToken.updateMany({ where: { userId: user.id, type: 'VERIFY_EMAIL', usedAt: null }, data: { usedAt: new Date() } });
    await this.prisma.emailToken.create({
      data: { userId: user.id, type: 'VERIFY_EMAIL', tokenHash: codeHash(user.id, `${code}:${newToken()}`), expiresAt: fromNow(CODE_MINUTES * 60_000) },
    }).then((t) => this.prisma.emailToken.update({ where: { id: t.id }, data: { tokenHash: codeHash(user.id, `${code}:${t.id}`) } }));
    const sent = await this.email.send(
      user.email,
      `${code} is your CareShelf verification code`,
      `Hi ${user.name}, welcome to CareShelf!\n\nYour verification code is: ${code}\n\nEnter it on the CareShelf website within ${CODE_MINUTES} minutes. If you did not create an account, ignore this email.`,
      { label: 'Open CareShelf', url: `${env.WEB_URL}/verify-email` },
      code,
    );
    return sent ? undefined : code;
  }

  /** Creates a single-use token and emails the link. Returns the link when email is disabled (demo mode). */
  private async issueToken(user: { id: string; email: string; name: string }, type: TokenType) {
    const token = newToken();
    await this.prisma.emailToken.updateMany({ where: { userId: user.id, type, usedAt: null }, data: { usedAt: new Date() } });
    await this.prisma.emailToken.create({
      data: { userId: user.id, type, tokenHash: sha256(token), expiresAt: fromNow(type === 'VERIFY_EMAIL' ? days(2) : hours(1)) },
    });
    const isVerify = type === 'VERIFY_EMAIL';
    const url = `${env.WEB_URL}/${isVerify ? 'verify-email' : 'reset-password'}?token=${token}`;
    const sent = await this.email.send(
      user.email,
      isVerify ? 'Verify your CareShelf email' : 'Reset your CareShelf password',
      isVerify
        ? `Hi ${user.name}, welcome to CareShelf! Confirm your email to start sharing.`
        : `Hi ${user.name}, use the link below to set a new password. It expires in 1 hour. If you did not ask for this, ignore this email.`,
      { label: isVerify ? 'Verify email' : 'Reset password', url },
    );
    if (sent) return undefined;
    // Demo mode without email: the sign-up owner may see their own verification link.
    // A reset link is only revealed outside production, because it would let anyone take over an account.
    return isVerify || !isProduction ? url : undefined;
  }

  private async consumeToken(token: string, type: TokenType) {
    const record = await this.prisma.emailToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!record || record.type !== type || record.usedAt || record.expiresAt < new Date())
      throw BadRequest('INVALID_TOKEN', 'This link is invalid or has expired. Please request a new one.');
    await this.prisma.emailToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
    return record;
  }

  createSession(userId: string) {
    return startSession(this.prisma, userId);
  }

  async changePassword(userId: string, sessionId: string | undefined, currentPassword: string | undefined, newPassword: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    // Members who joined with Google may set a first password without a current one.
    if (user.passwordHash && !(currentPassword && (await verifyPassword(currentPassword, user.passwordHash))))
      throw BadRequest('WRONG_PASSWORD', 'Your current password is incorrect');
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(newPassword) } }),
      // Other devices are signed out; this one stays signed in.
      this.prisma.session.deleteMany({ where: { userId, ...(sessionId && { id: { not: sessionId } }) } }),
    ]);
    await this.email.send(user.email, user.passwordHash ? 'Your CareShelf password was changed' : 'You set a CareShelf password', `Hi ${user.name}, your CareShelf password was just ${user.passwordHash ? 'changed' : 'set'} and your other devices were signed out. If this was not you, reset your password now.`, { label: 'Reset password', url: `${env.WEB_URL}/forgot-password` });
  }

  /**
   * Deletes the account. Exchanges, payments and reviews stay for the other members' records,
   * so the account is anonymised rather than erased: name, email, phone, photo and password are removed.
   */
  async deleteAccount(userId: string, input: { password?: string; confirm?: string }) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.passwordHash) {
      if (!(input.password && (await verifyPassword(input.password, user.passwordHash)))) throw BadRequest('WRONG_PASSWORD', 'Your password is incorrect');
    } else if (input.confirm?.trim().toUpperCase() !== 'DELETE') {
      throw BadRequest('CONFIRM_DELETE', 'Type DELETE to confirm');
    }
    if (user.role === 'ADMIN') throw BadRequest('ADMIN_ACCOUNT', 'Admin accounts cannot be deleted here');
    const [activeExchanges, approved, busyListings] = await Promise.all([
      this.prisma.exchange.count({ where: { OR: [{ giverId: userId }, { receiverId: userId }], status: { in: ['AWAITING_HANDOVER', 'ON_LOAN', 'DISPUTED'] } } }),
      this.prisma.itemRequest.count({ where: { status: 'APPROVED', OR: [{ requesterId: userId }, { listing: { ownerId: userId } }] } }),
      this.prisma.listing.count({ where: { ownerId: userId, status: { in: ['RESERVED', 'ON_LOAN'] } } }),
    ]);
    if (activeExchanges || approved || busyListings)
      throw BadRequest('ACTIVE_EXCHANGES', 'Finish or cancel your ongoing exchanges (handovers, loans, payments or disputes) before deleting your account.');

    const offered = await this.prisma.itemRequest.findMany({ where: { requesterId: userId, status: 'OFFERED' }, select: { listingId: true } });
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const own = await tx.listing.findMany({ where: { ownerId: userId, status: { in: ['PUBLISHED', 'PAUSED'] } }, select: { id: true } });
      await tx.listing.updateMany({ where: { id: { in: own.map((l) => l.id) } }, data: { status: 'REMOVED' } });
      await tx.itemRequest.updateMany({ where: { listingId: { in: own.map((l) => l.id) }, status: { in: ['QUEUED', 'OFFERED'] } }, data: { status: 'CANCELLED', closedAt: now } });
      await tx.itemRequest.updateMany({ where: { requesterId: userId, status: { in: ['QUEUED', 'OFFERED'] } }, data: { status: 'CANCELLED', closedAt: now } });
      await tx.wantedPost.updateMany({ where: { authorId: userId, status: 'ACTIVE' }, data: { status: 'REMOVED' } });
      await tx.session.deleteMany({ where: { userId } });
      await tx.emailToken.deleteMany({ where: { userId } });
      await tx.user.update({
        where: { id: userId },
        data: {
          status: 'DELETED', deletedAt: now, name: 'Deleted member', email: `deleted-${userId}@deleted.careshelf.invalid`,
          passwordHash: null, googleId: null, phone: null, bio: null, avatarUrl: null,
        },
      });
    });
    // Anyone waiting behind this member's offer gets their turn now.
    for (const o of offered) await this.queue.run(o.listingId, async (tx, notes) => { notes.push(...(await this.queue.advance(tx, o.listingId))); });
    await this.email.send(user.email, 'Your CareShelf account was deleted', `Hi ${user.name}, your CareShelf account has been deleted as you asked. Your listings and Wanted posts were removed. Thank you for sharing with your neighbours.`);
  }

  async signUp(input: SignUpInput) {
    const exists = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (exists) throw Conflict('EMAIL_TAKEN', 'An account with this email already exists. Try signing in.');
    const user = await this.prisma.user.create({
      data: { email: input.email, name: input.name, area: input.area, passwordHash: await hashPassword(input.password) },
    });
    const devCode = await this.issueCode(user);
    return { user, devCode };
  }

  async signIn(input: SignInInput) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    // Same message whether the email exists or not, so accounts cannot be discovered.
    if (!user || !user.passwordHash || !(await verifyPassword(input.password, user.passwordHash)))
      throw new AppError('INVALID_CREDENTIALS', 'Email or password is incorrect', 401);
    if (user.status === 'SUSPENDED')
      throw new AppError('ACCOUNT_SUSPENDED', 'Your account is suspended. Please contact the CareShelf team.', 403);
    return user;
  }

  async verifyEmail(userId: string, code: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.emailVerifiedAt) return;
    const record = await this.prisma.emailToken.findFirst({ where: { userId, type: 'VERIFY_EMAIL', usedAt: null }, orderBy: { createdAt: 'desc' } });
    if (!record || record.expiresAt < new Date() || record.attempts >= CODE_MAX_ATTEMPTS)
      throw BadRequest('CODE_EXPIRED', 'This code has expired or was tried too many times. Send a new code.');
    if (record.tokenHash !== codeHash(userId, `${code}:${record.id}`)) {
      const left = CODE_MAX_ATTEMPTS - record.attempts - 1;
      await this.prisma.emailToken.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
      throw BadRequest('WRONG_CODE', left > 0 ? `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'That code is not right. Send a new code.');
    }
    await this.prisma.$transaction([
      this.prisma.emailToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } }),
    ]);
  }

  async resendVerification(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.emailVerifiedAt) throw BadRequest('ALREADY_VERIFIED', 'Your email is already verified');
    const last = await this.prisma.emailToken.findFirst({ where: { userId, type: 'VERIFY_EMAIL' }, orderBy: { createdAt: 'desc' } });
    if (last && Date.now() - last.createdAt.getTime() < 60_000) throw BadRequest('TOO_SOON', 'Please wait a minute before asking for another code');
    return this.issueCode(user);
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status === 'SUSPENDED') return undefined;
    return this.issueToken(user, 'RESET_PASSWORD');
  }

  async resetPassword(token: string, password: string) {
    const record = await this.consumeToken(token, 'RESET_PASSWORD');
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: record.userId }, data: { passwordHash: await hashPassword(password) } }),
      this.prisma.session.deleteMany({ where: { userId: record.userId } }),
    ]);
  }
}

export const publicSelf = (u: any) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  status: u.status,
  area: u.area,
  avatarUrl: u.avatarUrl ?? null,
  emailVerified: !!u.emailVerifiedAt,
});

@Controller('auth')
export class AuthenticationController {
  constructor(private readonly auth: AuthenticationService, private readonly prisma: PrismaService) {}

  @Post('sign-up')
  async signUp(@Body(new ZodPipe(signUpSchema)) body: SignUpInput, @Res({ passthrough: true }) res: Response) {
    const { user, devCode } = await this.auth.signUp(body);
    setSessionCookie(res, await this.auth.createSession(user.id));
    return { user: publicSelf(user), devCode };
  }

  @Post('sign-in')
  @HttpCode(200)
  async signIn(@Body(new ZodPipe(signInSchema)) body: SignInInput, @Res({ passthrough: true }) res: Response) {
    const user = await this.auth.signIn(body);
    setSessionCookie(res, await this.auth.createSession(user.id));
    return { user: publicSelf(user) };
  }

  @Post('sign-out')
  @HttpCode(200)
  @OptionalAuth()
  async signOut(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    if (req.sessionId) await this.prisma.session.deleteMany({ where: { id: req.sessionId } });
    clearSessionCookie(res);
    return { ok: true };
  }

  @Get('me')
  @OptionalAuth()
  async me(@CurrentUser() user?: AuthUser) {
    return { user: user ? publicSelf(user) : null };
  }

  @Post('verify-email')
  @HttpCode(200)
  @Auth()
  async verify(@Body(new ZodPipe(verifyEmailSchema)) body: { code: string }, @CurrentUser() user: AuthUser) {
    await this.auth.verifyEmail(user.id, body.code);
    return { ok: true };
  }

  @Post('resend-verification')
  @HttpCode(200)
  @Auth()
  async resend(@CurrentUser() user: AuthUser) {
    return { ok: true, devCode: await this.auth.resendVerification(user.id) };
  }

  @Post('change-password')
  @HttpCode(200)
  @Auth()
  async changePassword(@Body(new ZodPipe(changePasswordSchema)) body: { currentPassword?: string; newPassword: string }, @CurrentUser() user: AuthUser, @Req() req: AuthedRequest) {
    await this.auth.changePassword(user.id, req.sessionId, body.currentPassword, body.newPassword);
    return { ok: true };
  }

  @Post('delete-account')
  @HttpCode(200)
  @Auth()
  async deleteAccount(@Body(new ZodPipe(deleteAccountSchema)) body: { password?: string; confirm?: string }, @CurrentUser() user: AuthUser, @Res({ passthrough: true }) res: Response) {
    await this.auth.deleteAccount(user.id, body);
    clearSessionCookie(res);
    return { ok: true };
  }

  @Post('forgot-password')
  @HttpCode(200)
  async forgot(@Body(new ZodPipe(forgotPasswordSchema)) body: { email: string }) {
    const devLink = await this.auth.forgotPassword(body.email);
    return { ok: true, message: 'If an account exists for that email, a reset link has been sent.', devLink };
  }

  @Post('reset-password')
  @HttpCode(200)
  async reset(@Body(new ZodPipe(resetPasswordSchema)) body: { token: string; password: string }) {
    await this.auth.resetPassword(body.token, body.password);
    return { ok: true };
  }
}

@Module({ imports: [RequestsModule], controllers: [AuthenticationController], providers: [AuthenticationService] })
export class AuthenticationModule {}
