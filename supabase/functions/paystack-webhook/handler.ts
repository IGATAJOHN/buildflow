import type { PaymentProvider } from '../_shared/billing/paystack.ts';
import { type PurchaseRepository, settlePurchase } from '../_shared/billing/purchases.ts';
import { UnavailableError } from '../_shared/errors.ts';
import { jsonResponse, type Logger, withHttp } from '../_shared/http.ts';
import { parseJsonBody, paystackEventSchema } from '../_shared/validation.ts';

export interface PaystackWebhookDeps {
  purchases: PurchaseRepository;
  payments: PaymentProvider | null;
  allowedOrigin: string;
  logger: Logger;
}

/**
 * Paystack calls this after a payment, which covers people who close the page before returning.
 * Anyone can call it, so the event is only a hint to look: the payment is confirmed with Paystack
 * itself, and a forged event achieves nothing. Errors make Paystack send the event again.
 */
export function createHandler(deps: PaystackWebhookDeps): (req: Request) => Promise<Response> {
  return withHttp(
    { methods: ['POST'], allowedOrigin: deps.allowedOrigin, logger: deps.logger },
    async (req) => {
      const { event, data } = await parseJsonBody(req, paystackEventSchema);
      if (event === 'charge.success' && data.reference) {
        const { payments } = deps;
        if (!payments) throw new UnavailableError('Payments aren’t set up yet.');
        const purchase = await deps.purchases.getPurchase(data.reference);
        if (purchase) await settlePurchase({ ...deps, payments }, purchase);
      }
      return jsonResponse({ received: true });
    },
  );
}
