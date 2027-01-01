import { type AuthVerifier, requireUser } from '../_shared/auth.ts';
import type { PaymentProvider } from '../_shared/billing/paystack.ts';
import type { PurchaseRepository } from '../_shared/billing/purchases.ts';
import {
  NotFoundError,
  RateLimitedError,
  UnavailableError,
  ValidationError,
} from '../_shared/errors.ts';
import { jsonResponse, type Logger, withHttp } from '../_shared/http.ts';
import { checkoutRequestSchema, parseJsonBody } from '../_shared/validation.ts';

const MAX_PENDING_PER_HOUR = 20;

export interface StartCheckoutDeps {
  auth: AuthVerifier;
  purchases: PurchaseRepository;
  payments: PaymentProvider | null;
  /** Where the web app runs, without a trailing slash. Paystack sends people back there. */
  appUrl: string;
  allowedOrigin: string;
  logger: Logger;
}

/** POST { packId } — returns { url } of a Paystack checkout page for one credit pack. */
export function createHandler(deps: StartCheckoutDeps): (req: Request) => Promise<Response> {
  return withHttp(
    { methods: ['POST'], allowedOrigin: deps.allowedOrigin, logger: deps.logger },
    async (req) => {
      const user = await requireUser(req, deps.auth);
      const { packId } = await parseJsonBody(req, checkoutRequestSchema);
      if (!deps.payments) throw new UnavailableError('Payments aren’t set up yet.');
      if (!user.email) throw new ValidationError('Add an email address to your account first.');

      // The price always comes from our own records, never from the browser.
      const pack = await deps.purchases.getPack(packId);
      if (!pack) throw new NotFoundError('This pack is no longer available.');
      if (await deps.purchases.countRecentPending(user.id) >= MAX_PENDING_PER_HOUR) {
        throw new RateLimitedError('Too many unfinished payments. Try again in an hour.');
      }
      const purchase = await deps.purchases.createPurchase(user.id, pack);
      const url = await deps.payments.startCheckout({
        email: user.email,
        amountKobo: purchase.price_kobo,
        reference: purchase.reference,
        returnUrl: `${deps.appUrl}/credits`,
      });
      return jsonResponse({ url });
    },
  );
}
