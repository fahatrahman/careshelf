import { Injectable, Logger } from '@nestjs/common';
import { env, sslcommerzEnabled } from '../../configuration/env';

const SANDBOX = 'https://sandbox.sslcommerz.com';

export interface InitPaymentInput {
  tranId: string;
  amount: number;
  productName: string;
  customer: { name: string; email: string; phone?: string | null; city: string };
}
export interface ValidatedPayment {
  valid: boolean;
  tranId?: string;
  amount?: number;
  currency?: string;
  bankTranId?: string;
  cardType?: string;
  raw: unknown;
}

/**
 * SSLCommerz SANDBOX gateway (test money only). Live credentials are never used.
 * Without sandbox credentials a built-in mock checkout is used so the flow still works locally.
 */
@Injectable()
export class PaymentGatewayService {
  private readonly logger = new Logger('PaymentGateway');
  readonly mode = sslcommerzEnabled ? 'sslcommerz-sandbox' : 'mock';

  async init(input: InitPaymentInput): Promise<string> {
    if (!sslcommerzEnabled) return `${env.WEB_URL}/payments/mock?tran=${encodeURIComponent(input.tranId)}`;
    const cb = `${env.PUBLIC_API_URL}/payments/sslcommerz`;
    const body = new URLSearchParams({
      store_id: env.SSLCOMMERZ_STORE_ID,
      store_passwd: env.SSLCOMMERZ_STORE_PASSWORD,
      total_amount: input.amount.toFixed(2),
      currency: 'BDT',
      tran_id: input.tranId,
      success_url: `${cb}/success`,
      fail_url: `${cb}/fail`,
      cancel_url: `${cb}/cancel`,
      ipn_url: `${cb}/ipn`,
      multi_card_name: 'bkash',
      cus_name: input.customer.name,
      cus_email: input.customer.email,
      cus_add1: input.customer.city,
      cus_city: input.customer.city,
      cus_postcode: '1000',
      cus_country: 'Bangladesh',
      cus_phone: input.customer.phone || '01700000000',
      shipping_method: 'NO',
      num_of_item: '1',
      product_name: input.productName.slice(0, 250),
      product_category: 'Community exchange',
      product_profile: 'general',
    });
    const res = await fetch(`${SANDBOX}/gwprocess/v4/api.php`, { method: 'POST', body });
    const data: any = await res.json().catch(() => ({}));
    if (data?.status !== 'SUCCESS' || !data?.GatewayPageURL) {
      this.logger.warn(`SSLCommerz init failed: ${data?.failedreason ?? res.status}`);
      throw new Error(data?.failedreason ?? 'Could not start the payment session');
    }
    return data.GatewayPageURL as string;
  }

  /** Server-side verification with the gateway's validation service. Never trust the browser redirect alone. */
  async validate(valId: string): Promise<ValidatedPayment> {
    if (!sslcommerzEnabled) return { valid: false, raw: { error: 'sandbox not configured' } };
    const url = `${SANDBOX}/validator/api/validationserverAPI.php?${new URLSearchParams({
      val_id: valId, store_id: env.SSLCOMMERZ_STORE_ID, store_passwd: env.SSLCOMMERZ_STORE_PASSWORD, format: 'json',
    })}`;
    const res = await fetch(url);
    const data: any = await res.json().catch(() => ({}));
    const valid = data?.status === 'VALID' || data?.status === 'VALIDATED';
    return {
      valid,
      tranId: data?.tran_id,
      amount: data?.amount ? Math.round(Number(data.amount)) : undefined,
      currency: data?.currency,
      bankTranId: data?.bank_tran_id,
      cardType: data?.card_type,
      raw: data,
    };
  }
}
