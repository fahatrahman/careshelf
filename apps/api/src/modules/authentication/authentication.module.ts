import { Body, Controller, Get, HttpCode, Injectable, Module, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { forgotPasswordSchema, resetPasswordSchema, signInSchema, signUpSchema, verifyEmailSchema } from '@careshelf/contracts';
import type { SignInInput, SignUpInput } from '@careshelf/contracts';
import { hashPassword, verifyPassword } from '@careshelf/database';
import {
  Auth, AuthUser, AuthedRequest, CurrentUser, OptionalAuth, SESSION_DAYS, clearSessionCookie, newToken, setSessionCookie, sha256,
} from '../../common/auth';
import { AppError, BadRequest, Conflict } from '../../common/errors';
import { days, fromNow, hours } from '../../common/time';
import { ZodPipe } from '../../common/zod.pipe';
import { env, isProduction } from '../../configuration/env';
import { PrismaService } from '../../database/prisma.service';
import { EmailService } from '../../integrations/email/email.service';

type TokenType = 'VERIFY_EMAIL' | 'RESET_PASSWORD';

@Injectable()
export class AuthenticationService {
  constructor(private readonly prisma: PrismaService, private readonly email: EmailService) {}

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

  async createSession(userId: string) {
    const token = newToken();
    await this.prisma.session.create({ data: { userId, tokenHash: sha256(token), expiresAt: fromNow(days(SESSION_DAYS)) } });
    return token;
  }

  async signUp(input: SignUpInput) {
    const exists = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (exists) throw Conflict('EMAIL_TAKEN', 'An account with this email already exists. Try signing in.');
    const user = await this.prisma.user.create({
      data: { email: input.email, name: input.name, area: input.area, passwordHash: await hashPassword(input.password) },
    });
    const devLink = await this.issueToken(user, 'VERIFY_EMAIL');
    return { user, devLink };
  }

  async signIn(input: SignInInput) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    // Same message whether the email exists or not, so accounts cannot be discovered.
    if (!user || !(await verifyPassword(input.password, user.passwordHash)))
      throw new AppError('INVALID_CREDENTIALS', 'Email or password is incorrect', 401);
    if (user.status === 'SUSPENDED')
      throw new AppError('ACCOUNT_SUSPENDED', 'Your account is suspended. Please contact the CareShelf team.', 403);
    return user;
  }

  async verifyEmail(token: string) {
    const record = await this.consumeToken(token, 'VERIFY_EMAIL');
    await this.prisma.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } });
  }

  async resendVerification(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.emailVerifiedAt) throw BadRequest('ALREADY_VERIFIED', 'Your email is already verified');
    return this.issueToken(user, 'VERIFY_EMAIL');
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
    const { user, devLink } = await this.auth.signUp(body);
    setSessionCookie(res, await this.auth.createSession(user.id));
    return { user: publicSelf(user), devLink };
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
  async verify(@Body(new ZodPipe(verifyEmailSchema)) body: { token: string }) {
    await this.auth.verifyEmail(body.token);
    return { ok: true };
  }

  @Post('resend-verification')
  @HttpCode(200)
  @Auth()
  async resend(@CurrentUser() user: AuthUser) {
    return { ok: true, devLink: await this.auth.resendVerification(user.id) };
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

@Module({ controllers: [AuthenticationController], providers: [AuthenticationService] })
export class AuthenticationModule {}
