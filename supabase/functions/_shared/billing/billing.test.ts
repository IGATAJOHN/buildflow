import { assertEquals, assertRejects } from '@std/assert';
import { createHandler as confirmHandler } from '../../confirm-payment/handler.ts';
import { createHandler as webhookHandler } from '../../paystack-webhook/handler.ts';
import { createHandler as checkoutHandler } from '../../start-checkout/handler.ts';
import { RepositoryError } from '../errors.ts';
import { captureLogs, FakeAuthVerifier, OTHER_USER_ID, OWNER_ID, readJson } from '../test_utils.ts';
import { createPaystack, type PaymentCheck, type PaymentProvider } from './paystack.ts';
import type { CreditPack, Purchase, PurchaseRepository } from './purchases.ts';

const PACK: CreditPack = { id: 'small', name: 'Small', credits: 15, price_kobo: 500_000 };
const PAID: PaymentCheck = {
  succeeded: true,
  amountKobo: 500_000,
  currency: 'NGN',
  isTest: true,
};

function setup(options: { payment?: PaymentCheck | Error; pending?: number; off?: boolean } = {}) {
  const purchase: Purchase = {
    owner_id: OWNER_ID,
    reference: 'bf-1',
    credits: 15,
    price_kobo: 500_000,
    status: 'pending',
  };
  const checkouts: Parameters<PaymentProvider['startCheckout']>[0][] = [];
  const calls = { checked: 0, completed: 0 };
  const purchases: PurchaseRepository = {
    getPack: (id) => Promise.resolve(id === PACK.id ? PACK : null),
    countRecentPending: () => Promise.resolve(options.pending ?? 0),
    createPurchase: () => Promise.resolve({ ...purchase }),
    getPurchase: (ref) => Promise.resolve(ref === purchase.reference ? { ...purchase } : null),
    completePurchase: (_ref, payment) => {
      calls.completed++;
      if (payment.currency === 'NGN' && payment.amountKobo >= purchase.price_kobo) {
        purchase.status = 'paid';
      }
      return Promise.resolve(purchase.status === 'paid');
    },
  };
  const payments: PaymentProvider = {
    startCheckout: (input) => {
      checkouts.push(input);
      return Promise.resolve('https://checkout.paystack.com/abc');
    },
    checkPayment: () => {
      calls.checked++;
      const payment = options.payment ?? PAID;
      return payment instanceof Error ? Promise.reject(payment) : Promise.resolve(payment);
    },
  };
  const logs = captureLogs();
  const deps = {
    auth: new FakeAuthVerifier({
      owner: { id: OWNER_ID, email: 'owner@example.com' },
      other: { id: OTHER_USER_ID, email: 'other@example.com' },
    }),
    purchases,
    payments: options.off ? null : payments,
    allowedOrigin: '*',
    logger: logs.logger,
  };
  return {
    purchase,
    checkouts,
    calls,
    logs,
    checkout: checkoutHandler({ ...deps, appUrl: 'https://app.example' }),
    confirm: confirmHandler(deps),
    webhook: webhookHandler(deps),
  };
}

const post = (body: unknown, token?: string) =>
  new Request('http://localhost/f', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(body),
  });
const charge = (reference = 'bf-1') => post({ event: 'charge.success', data: { reference } });

Deno.test('start-checkout: charges our own price and returns to the app', async () => {
  const t = setup();
  const res = await t.checkout(post({ packId: 'small', price_kobo: 1 }, 'owner'));
  assertEquals(await readJson(res), { url: 'https://checkout.paystack.com/abc' });
  assertEquals(t.checkouts, [{
    email: 'owner@example.com',
    amountKobo: 500_000,
    reference: 'bf-1',
    returnUrl: 'https://app.example/credits',
  }]);
});

Deno.test('start-checkout: refuses bad requests', async () => {
  assertEquals((await setup().checkout(post({ packId: 'small' }))).status, 401);
  assertEquals((await setup().checkout(post({}, 'owner'))).status, 422);
  assertEquals((await setup().checkout(post({ packId: 'nope' }, 'owner'))).status, 404);
  assertEquals(
    (await setup({ pending: 20 }).checkout(post({ packId: 'small' }, 'owner'))).status,
    429,
  );
  assertEquals(
    (await setup({ off: true }).checkout(post({ packId: 'small' }, 'owner'))).status,
    503,
  );
});

Deno.test('confirm-payment: gives credits once, only to the buyer', async () => {
  const t = setup();
  assertEquals((await t.confirm(post({ reference: 'bf-1' }, 'other'))).status, 404);
  assertEquals((await t.confirm(post({ reference: 'bf-2' }, 'owner'))).status, 404);
  assertEquals((await t.confirm(post({ reference: 'bf-1' }))).status, 401);
  assertEquals(t.calls.checked, 0);
  for (let i = 0; i < 2; i++) {
    const res = await t.confirm(post({ reference: 'bf-1' }, 'owner'));
    assertEquals(await readJson(res), { paid: true, credits: 15 });
  }
  assertEquals(t.calls, { checked: 1, completed: 1 });
});

Deno.test('confirm-payment: gives nothing for unpaid or underpaid purchases', async () => {
  const unpaid = setup({ payment: { ...PAID, succeeded: false } });
  const res = await unpaid.confirm(post({ reference: 'bf-1' }, 'owner'));
  assertEquals(await readJson(res), { paid: false, credits: 15 });
  assertEquals(unpaid.calls.completed, 0);

  for (const payment of [{ ...PAID, amountKobo: 100 }, { ...PAID, currency: 'GHS' }]) {
    const t = setup({ payment });
    const body = await readJson(await t.confirm(post({ reference: 'bf-1' }, 'owner')));
    assertEquals(body.paid, false);
    assertEquals(t.logs.entries[0].msg, 'payment does not match purchase');
  }
});

Deno.test('paystack-webhook: confirms with Paystack instead of trusting the event', async () => {
  const forged = setup({ payment: { ...PAID, succeeded: false } });
  assertEquals((await forged.webhook(charge())).status, 200);
  assertEquals(forged.purchase.status, 'pending');

  const real = setup();
  assertEquals((await real.webhook(charge())).status, 200);
  assertEquals((await real.webhook(charge())).status, 200);
  assertEquals(real.purchase.status, 'paid');
  assertEquals(real.calls.completed, 1);
});

Deno.test('paystack-webhook: ignores other events and asks for a retry on errors', async () => {
  const t = setup();
  const transfer = post({ event: 'transfer.success', data: { reference: 'bf-1' } });
  assertEquals((await t.webhook(transfer)).status, 200);
  assertEquals((await t.webhook(charge('unknown'))).status, 200);
  assertEquals(t.calls.checked, 0);
  const down = setup({ payment: new RepositoryError('down') });
  assertEquals((await down.webhook(charge())).status, 500);
  assertEquals(down.purchase.status, 'pending');
});

Deno.test('paystack: sends the right requests and reads the replies', async () => {
  const requests: { url: string; body: unknown; auth: string | null }[] = [];
  const replies: Response[] = [
    Response.json({ status: true, data: { authorization_url: 'https://checkout.paystack.com/x' } }),
    Response.json({
      status: true,
      data: {
        status: 'success',
        reference: 'bf-1',
        amount: 500_000,
        currency: 'NGN',
        domain: 'test',
      },
    }),
    Response.json({ status: false, message: 'Invalid key' }, { status: 401 }),
  ];
  const fake = ((url: string, init: RequestInit) => {
    requests.push({
      url,
      body: init.body ? JSON.parse(String(init.body)) : null,
      auth: new Headers(init.headers).get('Authorization'),
    });
    return Promise.resolve(replies.shift()!);
  }) as typeof fetch;
  const paystack = createPaystack('sk_test_x', 'SPL_1', fake);
  const input = {
    email: 'a@example.com',
    amountKobo: 500_000,
    reference: 'bf-1',
    returnUrl: 'https://app.example/credits',
  };
  assertEquals(await paystack.startCheckout(input), 'https://checkout.paystack.com/x');
  assertEquals(await paystack.checkPayment('bf-1'), PAID);
  await assertRejects(() => paystack.checkPayment('bf-1'), RepositoryError);
  assertEquals(requests[0], {
    url: 'https://api.paystack.co/transaction/initialize',
    auth: 'Bearer sk_test_x',
    body: {
      email: 'a@example.com',
      amount: 500_000,
      currency: 'NGN',
      reference: 'bf-1',
      callback_url: 'https://app.example/credits',
      split_code: 'SPL_1',
    },
  });
  assertEquals(requests[1].url, 'https://api.paystack.co/transaction/verify/bf-1');
});
