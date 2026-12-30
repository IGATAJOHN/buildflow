import { getAppDeps } from '../deps.ts';
import { createPaystack } from './paystack.ts';

/** Dependencies of the payment functions. `payments` is null until a Paystack key is configured. */
export function getBillingDeps() {
  const { config, auth, logger, purchases } = getAppDeps();
  const secretKey = Deno.env.get('PAYSTACK_SECRET_KEY')?.trim();
  return {
    auth,
    logger,
    purchases,
    allowedOrigin: config.allowedOrigin,
    payments: secretKey
      ? createPaystack(secretKey, Deno.env.get('PAYSTACK_SPLIT_CODE')?.trim())
      : null,
  };
}
