import { RepositoryError } from '../errors.ts';

export interface PaymentCheck {
  succeeded: boolean;
  amountKobo: number;
  currency: string;
  isTest: boolean;
}

export interface PaymentProvider {
  /** Creates a checkout page and returns its address. */
  startCheckout(input: {
    email: string;
    amountKobo: number;
    reference: string;
    returnUrl: string;
  }): Promise<string>;
  /** Asks the provider what really happened to a payment. */
  checkPayment(reference: string): Promise<PaymentCheck>;
}

/** Paystack's API. The test or live mode follows from the secret key. */
export function createPaystack(
  secretKey: string,
  /** Shares each payment between bank accounts, as set up in the Paystack dashboard. */
  splitCode?: string,
  fetchFn: typeof fetch = fetch,
): PaymentProvider {
  const call = async (path: string, body?: unknown) => {
    const res = await fetchFn(`https://api.paystack.co${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    const json = await res.json().catch(() => null) as
      | { status?: boolean; message?: string; data?: Record<string, unknown> }
      | null;
    if (!res.ok || !json?.status || !json.data) {
      throw new RepositoryError(`Paystack request failed (${res.status})`, {
        cause: json?.message ?? 'No details',
      });
    }
    return json.data;
  };

  return {
    async startCheckout({ email, amountKobo, reference, returnUrl }) {
      const data = await call('/transaction/initialize', {
        email,
        amount: amountKobo,
        currency: 'NGN',
        reference,
        callback_url: returnUrl,
        ...(splitCode ? { split_code: splitCode } : {}),
      });
      if (typeof data.authorization_url !== 'string') {
        throw new RepositoryError('Paystack returned no checkout address');
      }
      return data.authorization_url;
    },
    async checkPayment(reference) {
      const data = await call(`/transaction/verify/${encodeURIComponent(reference)}`);
      return {
        succeeded: data.status === 'success' && data.reference === reference,
        amountKobo: Number(data.amount),
        currency: String(data.currency),
        isTest: data.domain !== 'live',
      };
    },
  };
}
