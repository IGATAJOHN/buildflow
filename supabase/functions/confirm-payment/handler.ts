import { type AuthVerifier, requireUser } from '../_shared/auth.ts';
import type { PaymentProvider } from '../_shared/billing/paystack.ts';
import { type PurchaseRepository, settlePurchase } from '../_shared/billing/purchases.ts';
import { NotFoundError, UnavailableError } from '../_shared/errors.ts';
import { jsonResponse, type Logger, withHttp } from '../_shared/http.ts';
import { confirmPaymentSchema, parseJsonBody } from '../_shared/validation.ts';

export interface ConfirmPaymentDeps {
  auth: AuthVerifier;
  purchases: PurchaseRepository;
  payments: PaymentProvider | null;
  allowedOrigin: string;
  logger: Logger;
}

/**
 * POST { reference } — called when someone returns from Paystack, so they see their credits without
 * waiting for the webhook. Returns { paid, credits }.
 */
export function createHandler(deps: ConfirmPaymentDeps): (req: Request) => Promise<Response> {
  return withHttp(
    { methods: ['POST'], allowedOrigin: deps.allowedOrigin, logger: deps.logger },
    async (req) => {
      const user = await requireUser(req, deps.auth);
      const { reference } = await parseJsonBody(req, confirmPaymentSchema);
      const { payments } = deps;
      if (!payments) throw new UnavailableError('Payments aren’t set up yet.');
      const purchase = await deps.purchases.getPurchase(reference);
      if (!purchase || purchase.owner_id !== user.id) {
        throw new NotFoundError('We couldn’t find this payment.');
      }
      const paid = await settlePurchase({ ...deps, payments }, purchase);
      return jsonResponse({ paid, credits: purchase.credits });
    },
  );
}
