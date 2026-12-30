import type { SupabaseClient } from '@supabase/supabase-js';
import { RepositoryError } from '../errors.ts';
import type { Logger } from '../http.ts';
import type { PaymentCheck, PaymentProvider } from './paystack.ts';

export interface CreditPack {
  id: string;
  name: string;
  credits: number;
  price_kobo: number;
}

export interface Purchase {
  owner_id: string | null;
  reference: string;
  credits: number;
  price_kobo: number;
  status: 'pending' | 'paid' | 'refunded';
}

export interface PurchaseRepository {
  /** Null for unknown packs and packs no longer sold. */
  getPack(id: string): Promise<CreditPack | null>;
  countRecentPending(ownerId: string): Promise<number>;
  createPurchase(ownerId: string, pack: CreditPack): Promise<Purchase>;
  getPurchase(reference: string): Promise<Purchase | null>;
  /** Marks a purchase paid if the amount is right. Repeat calls change nothing. */
  completePurchase(reference: string, payment: PaymentCheck): Promise<boolean>;
}

/**
 * Gives the credits for a purchase if the provider confirms the payment. The provider is always
 * asked directly: neither the browser nor a webhook's contents are trusted.
 */
export async function settlePurchase(
  deps: { purchases: PurchaseRepository; payments: PaymentProvider; logger: Logger },
  purchase: Purchase,
): Promise<boolean> {
  if (purchase.status !== 'pending') return purchase.status === 'paid';
  const payment = await deps.payments.checkPayment(purchase.reference);
  if (!payment.succeeded) return false;
  const paid = await deps.purchases.completePurchase(purchase.reference, payment);
  if (!paid) {
    deps.logger({
      level: 'error',
      msg: 'payment does not match purchase',
      reference: purchase.reference,
      expectedKobo: purchase.price_kobo,
      paidKobo: payment.amountKobo,
      currency: payment.currency,
    });
  }
  return paid;
}

const PURCHASE_COLUMNS = 'owner_id, reference, credits, price_kobo, status';

function unwrap<T>(operation: string, result: { data: unknown; error: unknown }): T {
  if (result.error) {
    throw new RepositoryError(`Database operation failed: ${operation}`, { cause: result.error });
  }
  return result.data as T;
}

/** Needs a service-role client. */
export class SupabasePurchaseRepository implements PurchaseRepository {
  constructor(private readonly client: SupabaseClient) {}

  async getPack(id: string): Promise<CreditPack | null> {
    return unwrap(
      'getPack',
      await this.client.from('credit_packs').select('id, name, credits, price_kobo')
        .eq('id', id).eq('active', true).maybeSingle(),
    );
  }

  async countRecentPending(ownerId: string): Promise<number> {
    const result = await this.client.from('purchases')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', ownerId).eq('status', 'pending')
      .gt('created_at', new Date(Date.now() - 3_600_000).toISOString());
    unwrap('countRecentPending', result);
    return result.count ?? 0;
  }

  async createPurchase(ownerId: string, pack: CreditPack): Promise<Purchase> {
    return unwrap(
      'createPurchase',
      await this.client.from('purchases').insert({
        owner_id: ownerId,
        pack_name: pack.name,
        credits: pack.credits,
        price_kobo: pack.price_kobo,
      }).select(PURCHASE_COLUMNS).single(),
    );
  }

  async getPurchase(reference: string): Promise<Purchase | null> {
    return unwrap(
      'getPurchase',
      await this.client.from('purchases').select(PURCHASE_COLUMNS)
        .eq('reference', reference).maybeSingle(),
    );
  }

  async completePurchase(reference: string, payment: PaymentCheck): Promise<boolean> {
    return unwrap(
      'completePurchase',
      await this.client.rpc('complete_purchase', {
        p_reference: reference,
        p_amount_kobo: payment.amountKobo,
        p_currency: payment.currency,
        p_is_test: payment.isTest,
      }),
    );
  }
}
