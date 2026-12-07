import { Body, Controller, Get, HttpCode, Injectable, Logger, Module, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { AREA_LABELS } from '@careshelf/contracts';
import { Auth, AuthUser, CurrentUser } from '../../common/auth';
import { AuditService } from '../../common/audit.service';
import { BadRequest, Conflict, Forbidden, NotFound } from '../../common/errors';
import { ZodPipe } from '../../common/zod.pipe';
import { env, isProduction } from '../../configuration/env';
import { PrismaService } from '../../database/prisma.service';
import { PaymentGatewayService } from '../../integrations/payment-gateway/payment-gateway.service';
import { QueueService } from '../requests/queue.service';
import { RequestsModule, createExchange } from '../requests/requests.module';

/**
 * Test-mode payments through the SSLCommerz SANDBOX (bKash). No real money.
 * Paying within the 24-hour offer is how a buyer confirms a Paid item (product decision, 7 Dec 2026).
 * The amount always comes from the stored listing price — never from the browser.
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger('Payments');
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: PaymentGatewayService,
    private readonly queue: QueueService,
    private readonly audit: AuditService,
  ) {}

  async start(user: AuthUser, requestId: string) {
    const r = await this.prisma.itemRequest.findUnique({ where: { id: requestId }, include: { listing: true } });
    if (!r) throw NotFound('Request');
    if (r.requesterId !== user.id) throw Forbidden('Only the buyer can pay');
    if (r.listing.type !== 'PAID' || !r.listing.price) throw BadRequest('NOT_PAID_ITEM', 'This item does not need payment');
    if (r.status !== 'OFFERED') throw Conflict('NOT_YOUR_TURN', 'You can pay once it is your turn in the queue');
    if (r.offerExpiresAt && r.offerExpiresAt < new Date()) throw Conflict('OFFER_EXPIRED', 'Your 24-hour window has passed');
    const already = await this.prisma.payment.findFirst({ where: { requestId, status: 'PAID' } });
    if (already) throw Conflict('ALREADY_PAID', 'This item is already paid for');

    const me = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const tranId = `CS${Date.now().toString(36).toUpperCase()}${randomBytes(3).toString('hex').toUpperCase()}`;
    await this.prisma.payment.create({
      data: { tranId, requestId, listingId: r.listingId, buyerId: user.id, sellerId: r.listing.ownerId, amount: r.listing.price },
    });
    try {
      const url = await this.gateway.init({
        tranId,
        amount: r.listing.price,
        productName: r.listing.title,
        customer: { name: me.name, email: me.email, phone: me.phone, city: AREA_LABELS[me.area] },
      });
      return { url, tranId, mode: this.gateway.mode };
    } catch (e: any) {
      await this.prisma.payment.update({ where: { tranId }, data: { status: 'FAILED', failReason: e.message } });
      throw BadRequest('GATEWAY_ERROR', 'The payment gateway did not respond. Please try again.');
    }
  }

  /** Marks a gateway-verified payment as paid and approves the request. Idempotent: repeat callbacks do nothing. */
  async markPaid(tranId: string, verified: { amount?: number; valId?: string; bankTranId?: string; cardType?: string; raw?: unknown }) {
    const p = await this.prisma.payment.findUnique({ where: { tranId }, include: { listing: { select: { title: true } } } });
    if (!p) throw NotFound('Payment');
    if (p.status === 'PAID') return p;
    if (verified.amount != null && verified.amount !== p.amount) {
      await this.prisma.payment.update({ where: { tranId }, data: { status: 'FAILED', failReason: `Amount mismatch (${verified.amount} vs ${p.amount})`, rawResponse: verified.raw as any } });
      throw BadRequest('AMOUNT_MISMATCH', 'Payment amount did not match');
    }
    return this.queue.run(p.listingId, async (tx, notes) => {
      const fresh = await tx.payment.findUniqueOrThrow({ where: { tranId } });
      if (fresh.status === 'PAID') return fresh;
      const r = await tx.itemRequest.findUniqueOrThrow({ where: { id: p.requestId }, include: { listing: true } });
      const stillValid = r.status === 'OFFERED';
      const paid = await tx.payment.update({
        where: { tranId },
        data: {
          status: 'PAID', paidAt: new Date(), valId: verified.valId, bankTranId: verified.bankTranId, cardType: verified.cardType,
          rawResponse: verified.raw as any,
          failReason: stillValid ? null : 'Paid after the offer closed — test refund needed (Admin)',
        },
      });
      if (stillValid) {
        const exchange = await createExchange(tx, r);
        notes.push(
          { userId: p.sellerId, type: 'PAYMENT_RECEIVED', title: `Paid: "${p.listing.title}" (৳${p.amount})`, body: 'The buyer paid (test mode). Arrange the handover — contact details are now visible.', link: `/exchanges/${exchange.id}`, email: true },
          { userId: p.buyerId, type: 'PAYMENT_SUCCESS', title: `Payment successful for "${p.listing.title}"`, body: `Receipt ${tranId}. Arrange the handover with the seller.`, link: `/exchanges/${exchange.id}`, email: true },
        );
      } else {
        await this.audit.record(null, 'PAYMENT_AFTER_OFFER_CLOSED', 'PAYMENT', paid.id, { tranId }, tx);
      }
      return paid;
    });
  }

  async markFailed(tranId: string, status: 'FAILED' | 'CANCELLED', reason: string, raw?: unknown) {
    await this.prisma.payment.updateMany({ where: { tranId, status: 'INITIATED' }, data: { status, failReason: reason, rawResponse: raw as any } });
  }

  /** SSLCommerz success/IPN: verify val_id with the gateway before trusting anything. */
  async handleGatewayCallback(body: Record<string, string>) {
    const tranId = body.tran_id;
    if (!tranId) throw BadRequest('BAD_CALLBACK', 'Missing transaction');
    if (!body.val_id) {
      await this.markFailed(tranId, 'FAILED', 'No validation id from gateway', body);
      return tranId;
    }
    const v = await this.gateway.validate(body.val_id);
    if (!v.valid || v.tranId !== tranId || (v.currency && v.currency !== 'BDT')) {
      await this.markFailed(tranId, 'FAILED', 'Gateway validation failed', v.raw);
      return tranId;
    }
    await this.markPaid(tranId, { amount: v.amount, valId: body.val_id, bankTranId: v.bankTranId, cardType: v.cardType, raw: v.raw });
    return tranId;
  }

  history(userId: string) {
    return this.prisma.payment.findMany({
      where: { OR: [{ buyerId: userId }, { sellerId: userId }], status: { not: 'INITIATED' } },
      orderBy: { createdAt: 'desc' },
      include: { listing: { select: { id: true, title: true } }, buyer: { select: { name: true } }, seller: { select: { name: true } } },
    }).then((rows) => rows.map((p) => ({ ...p, rawResponse: undefined, role: p.buyerId === userId ? 'BUYER' : 'SELLER' })));
  }

  async receipt(user: AuthUser, tranId: string) {
    const p = await this.prisma.payment.findUnique({
      where: { tranId },
      include: { listing: { select: { id: true, title: true } }, buyer: { select: { name: true, email: true } }, seller: { select: { name: true } }, request: { select: { exchange: { select: { id: true } } } } },
    });
    if (!p) throw NotFound('Payment');
    if (p.buyerId !== user.id && p.sellerId !== user.id && user.role !== 'ADMIN') throw Forbidden();
    return { ...p, rawResponse: undefined, exchangeId: p.request.exchange?.id ?? null, mode: this.gateway.mode };
  }
}

const gatewayForm = z.record(z.string(), z.any());

@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService, private readonly gateway: PaymentGatewayService) {}

  @Post('start')
  @Auth('verified')
  start(@CurrentUser() u: AuthUser, @Body(new ZodPipe(z.object({ requestId: z.string().min(1) }))) body: { requestId: string }) {
    return this.payments.start(u, body.requestId);
  }

  @Get('mine')
  @Auth()
  mine(@CurrentUser() u: AuthUser) {
    return this.payments.history(u.id);
  }

  @Get('receipt/:tranId')
  @Auth()
  receipt(@CurrentUser() u: AuthUser, @Param('tranId') tranId: string) {
    return this.payments.receipt(u, tranId);
  }

  /* ---- SSLCommerz sandbox callbacks (browser POST redirects + server IPN) ---- */
  @Post('sslcommerz/success')
  async success(@Body(new ZodPipe(gatewayForm)) body: Record<string, string>, @Res() res: Response) {
    const tranId = await this.payments.handleGatewayCallback(body).catch(() => body.tran_id);
    res.redirect(303, `${env.WEB_URL}/payments/result?tran=${encodeURIComponent(tranId ?? '')}`);
  }
  @Post('sslcommerz/ipn')
  @HttpCode(200)
  async ipn(@Body(new ZodPipe(gatewayForm)) body: Record<string, string>) {
    if (body.status === 'VALID' || body.status === 'VALIDATED') await this.payments.handleGatewayCallback(body).catch(() => null);
    return { ok: true };
  }
  @Post('sslcommerz/fail')
  async fail(@Body(new ZodPipe(gatewayForm)) body: Record<string, string>, @Res() res: Response) {
    if (body.tran_id) await this.payments.markFailed(body.tran_id, 'FAILED', body.error || 'Payment failed at the gateway', body);
    res.redirect(303, `${env.WEB_URL}/payments/result?tran=${encodeURIComponent(body.tran_id ?? '')}`);
  }
  @Post('sslcommerz/cancel')
  async cancel(@Body(new ZodPipe(gatewayForm)) body: Record<string, string>, @Res() res: Response) {
    if (body.tran_id) await this.payments.markFailed(body.tran_id, 'CANCELLED', 'Cancelled by the buyer', body);
    res.redirect(303, `${env.WEB_URL}/payments/result?tran=${encodeURIComponent(body.tran_id ?? '')}`);
  }

  /* ---- Mock checkout, used only when sandbox credentials are not configured ---- */
  @Post('mock/complete')
  @Auth()
  async mockComplete(@CurrentUser() u: AuthUser, @Body(new ZodPipe(z.object({ tranId: z.string(), outcome: z.enum(['success', 'fail', 'cancel']) }))) body: { tranId: string; outcome: string }) {
    if (this.gateway.mode !== 'mock' || isProduction) throw Forbidden('Mock payments are disabled');
    const p = await this.payments.receipt(u, body.tranId);
    if (p.buyerId !== u.id) throw Forbidden();
    if (body.outcome === 'success') await this.payments.markPaid(body.tranId, { amount: p.amount, valId: 'MOCK', cardType: 'bKash (mock)' });
    else await this.payments.markFailed(body.tranId, body.outcome === 'fail' ? 'FAILED' : 'CANCELLED', `Mock ${body.outcome}`);
    return { ok: true };
  }
}

@Module({ imports: [RequestsModule], controllers: [PaymentsController], providers: [PaymentsService] })
export class PaymentsModule {}
