import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it, mock } from 'node:test';
import { PaymentError } from '@unchainedshop/core';

interface StubTransaction {
  id: number;
  state: string;
  currency: string;
  authorizationAmount: number;
  completedAmount?: number;
  metaData: { orderPaymentId: string };
  failCompletion?: boolean;
}

const stub = new Map<number, StubTransaction>();
const executed: string[] = [];
const refunds = new Set<string>();
let nextId = 41;

const transaction = (orderPaymentId: string, state: string, fields: Partial<StubTransaction> = {}) => {
  nextId += 1;
  stub.set(nextId, {
    id: nextId,
    state,
    currency: 'CHF',
    authorizationAmount: 10,
    completedAmount: state === 'COMPLETED' ? 10 : undefined,
    metaData: { orderPaymentId },
    ...fields,
  });
  return stub.get(nextId)!;
};

const modules = { currencies: { findCurrency: async () => ({ decimals: 2 }) } };
const order = { _id: 'order', currencyCode: 'CHF', calculation: [{ category: 'ITEMS', amount: 1000 }] };

describe('PostFinance Checkout', () => {
  let server: Server;
  let actionsFor: (orderPayment: Record<string, unknown>) => any;
  let webhook: (request: Request, context: any) => Promise<Response>;
  const env = ['PFCHECKOUT_API_URL', 'PFCHECKOUT_SPACE_ID', 'PFCHECKOUT_USER_ID', 'PFCHECKOUT_SECRET'];
  const previous = Object.fromEntries(env.map((key) => [key, process.env[key]]));

  before(async () => {
    server = createServer(async (req, res) => {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const url = new URL(req.url!, 'http://stub');
      const found = stub.get(
        Number(url.searchParams.get('id') ?? url.searchParams.get('transactionId')),
      );
      const reply = (status: number, body?: unknown) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(body ?? {}));
      };
      if (url.pathname === '/transaction/read') return found ? reply(200, found) : reply(404);
      if (url.pathname === '/transaction-completion/read') {
        return reply(200, { linkedTransaction: Number(url.searchParams.get('id')) - 1000 });
      }
      if (url.pathname === '/refund/refund') {
        const { transaction: id, externalId, amount } = JSON.parse(raw);
        if (!refunds.has(externalId)) {
          refunds.add(externalId);
          executed.push(`refund ${id} ${amount}`);
        }
        return reply(200, { externalId });
      }
      if (found?.state !== 'AUTHORIZED') return reply(409, { message: 'wrong state' });
      if (url.pathname === '/transaction-completion/completeOnline') {
        if (found.failCompletion) return reply(500, { message: 'processor unavailable' });
        executed.push(`complete ${found.id}`);
        Object.assign(found, { state: 'COMPLETED', completedAmount: found.authorizationAmount });
        return reply(200, {});
      }
      executed.push(`void ${found.id}`);
      found.state = 'VOIDED';
      return reply(200, {});
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    Object.assign(process.env, {
      PFCHECKOUT_API_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      PFCHECKOUT_SPACE_ID: '1',
      PFCHECKOUT_USER_ID: '1',
      PFCHECKOUT_SECRET: Buffer.from('secret').toString('base64'),
    });
    const { PostfinanceCheckout } = await import('./adapter.ts');
    ({ postfinanceCheckoutWebhookHandler: webhook } = await import('./webhook.ts'));
    actionsFor = (orderPayment) =>
      PostfinanceCheckout.actions([], { order, orderPayment, modules } as any);
  });

  after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    server.close();
  });

  it('stores the transaction id PostFinance reports', async () => {
    const { id } = transaction('payment', 'AUTHORIZED');
    const result = await actionsFor({ _id: 'payment' }).charge({ transactionId: `0${id}` });
    assert.equal(result.transactionId, String(id));
  });

  it('completes an authorization once and refuses to confirm one that cannot be completed', async () => {
    const authorized = transaction('payment', 'AUTHORIZED');
    const confirm = () => actionsFor({ _id: 'payment', transactionId: String(authorized.id) }).confirm();
    assert.deepEqual([await confirm(), await confirm()], [true, true]);
    assert.deepEqual(
      executed.filter((call) => call === `complete ${authorized.id}`),
      [`complete ${authorized.id}`],
    );

    const voided = transaction('payment', 'VOIDED');
    await assert.rejects(
      actionsFor({ _id: 'payment', transactionId: String(voided.id) }).confirm(),
      (error: Error) => error.cause === PaymentError.NOT_CAPTURABLE,
    );
    const failing = transaction('payment', 'AUTHORIZED', { failCompletion: true });
    await assert.rejects(
      actionsFor({ _id: 'payment', transactionId: String(failing.id) }).confirm(),
      /could not be completed/,
    );
  });

  it('voids or refunds only the transactions of its own order payment, once', async () => {
    const foreign = transaction('other', 'AUTHORIZED');
    assert.equal(
      await actionsFor({ _id: 'payment', transactionId: String(foreign.id) }).cancel(),
      false,
    );
    assert.equal(foreign.state, 'AUTHORIZED');

    for (const state of ['AUTHORIZED', 'COMPLETED']) {
      const own = transaction('payment', state);
      const cancel = () => actionsFor({ _id: 'payment', transactionId: String(own.id) }).cancel();
      assert.deepEqual([await cancel(), await cancel()], [true, true]);
    }
    assert.deepEqual(executed.slice(-2), [`void ${nextId - 1}`, `refund ${nextId} 10`]);
  });

  it('hands authorizations and completions to core and ignores what cannot pay', async () => {
    const authorized = transaction('payment', 'AUTHORIZED');
    const voided = transaction('payment', 'VOIDED');
    const checkoutOrRelease = mock.fn(async () => ({ releasedBecause: 'Not enough units left' }));
    const context = {
      modules: {
        ...modules,
        orders: { payments: { findOrderPayment: async () => ({ _id: 'payment', orderId: 'order' }) } },
      },
      services: { orders: { checkoutOrRelease } },
    };
    const deliver = async (listenerEntityTechnicalName: string, entityId: number) => {
      const response = await webhook(
        new Request('https://shop.example/payment/postfinance-checkout', {
          method: 'POST',
          body: JSON.stringify({ listenerEntityTechnicalName, entityId }),
        }),
        context,
      );
      return [response.status, (await response.json()).message];
    };

    assert.deepEqual(await deliver('Transaction', authorized.id), [
      200,
      'payment released: Not enough units left',
    ]);
    assert.deepEqual(await deliver('TransactionCompletion', authorized.id + 1000), [
      200,
      'payment released: Not enough units left',
    ]);
    assert.deepEqual(await deliver('Transaction', voided.id), [
      200,
      'Unhandled transaction state: VOIDED',
    ]);
    assert.equal(checkoutOrRelease.mock.callCount(), 2);
    const [, { transactionId, paysOrder }] = checkoutOrRelease.mock.calls[0].arguments as any;
    assert.equal(transactionId, String(authorized.id));
    const orderOf = (amount: number) => ({ ...order, calculation: [{ category: 'ITEMS', amount }] });
    assert.deepEqual([await paysOrder(orderOf(1000)), await paysOrder(orderOf(2000))], [true, false]);
  });
});
