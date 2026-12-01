import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it, mock } from 'node:test';
import { mongodb } from '@unchainedshop/mongodb';
import { PaymentError } from '@unchainedshop/core';
import { WorldlineSaferpay } from './adapter.ts';
import { saferpayWebhookHandler } from './webhook.ts';
import { buildSignature } from './buildSignature.ts';

const stub = new Map<
  string,
  { Id: string; Status: string; Amount: { Value: string; CurrencyCode: string } }
>();
const captures: string[] = [];
const cancels: string[] = [];
const local = new Map<string, { _id: mongodb.ObjectId; orderPaymentId: string; token: string }>();

const transaction = (orderPaymentId: string, Status: string) => {
  const _id = new mongodb.ObjectId();
  const token = `token-${_id.toHexString()}`;
  local.set(_id.toHexString(), { _id, orderPaymentId, token });
  stub.set(token, {
    Id: `saferpay-${_id.toHexString()}`,
    Status,
    Amount: { Value: '1000', CurrencyCode: 'CHF' },
  });
  return { hex: _id.toHexString(), saferpay: stub.get(token)! };
};

const modules = {
  saferpayTransactions: {
    findTransactionById: async (_id: mongodb.ObjectId) => local.get(_id.toHexString()) ?? null,
  },
  currencies: { findCurrency: async () => ({ decimals: 2 }) },
};
const order = { _id: 'order', currencyCode: 'CHF', calculation: [{ category: 'ITEMS', amount: 1000 }] };
const actionsFor = (orderPayment: Record<string, unknown>) =>
  WorldlineSaferpay.actions([{ key: 'terminalId', value: 'terminal' }], {
    order,
    orderPayment,
    modules,
  } as any);

describe('Worldline Saferpay', () => {
  let server: Server;
  const env = [
    'SAFERPAY_BASE_URL',
    'SAFERPAY_CUSTOMER_ID',
    'SAFERPAY_API_USER',
    'SAFERPAY_API_PASSWORD',
  ];
  const previous = Object.fromEntries(env.map((key) => [key, process.env[key]]));

  before(async () => {
    server = createServer(async (req, res) => {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw);
      const found =
        stub.get(body.Token) ??
        [...stub.values()].find(({ Id }) => Id === body.TransactionReference?.TransactionId);
      const reply = (json: Record<string, unknown>) => {
        res.writeHead(json.ErrorName ? 402 : 200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(json));
      };
      const wrongState = { ErrorName: 'TRANSACTION_IN_WRONG_STATE', Behavior: 'DO_NOT_RETRY' };
      if (req.url?.endsWith('/PaymentPage/Assert')) return reply({ Transaction: found });
      if (found?.Status !== 'AUTHORIZED') return reply(wrongState);
      if (req.url?.endsWith('/Transaction/Capture')) {
        captures.push(found.Id);
        found.Status = 'CAPTURED';
        return reply({ CaptureId: `${found.Id}-capture`, Status: 'CAPTURED' });
      }
      cancels.push(found.Id);
      found.Status = 'CANCELED';
      return reply({ TransactionId: found.Id });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    Object.assign(process.env, {
      SAFERPAY_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      SAFERPAY_CUSTOMER_ID: 'customer',
      SAFERPAY_API_USER: 'user',
      SAFERPAY_API_PASSWORD: 'password',
    });
  });

  after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    server.close();
  });

  it('stores the transaction id as the notification reports it', async () => {
    const { hex } = transaction('payment', 'AUTHORIZED');
    const result = await actionsFor({ _id: 'payment' }).charge({ transactionId: hex.toUpperCase() });
    assert.equal(result && result.transactionId, hex);
  });

  it('captures an authorization once and refuses to confirm a cancelled one', async () => {
    const authorized = transaction('payment', 'AUTHORIZED');
    const confirm = () => actionsFor({ _id: 'payment', transactionId: authorized.hex }).confirm();
    assert.deepEqual([await confirm(), await confirm()], [true, true]);
    assert.deepEqual(
      captures.filter((id) => id === authorized.saferpay.Id),
      [authorized.saferpay.Id],
    );

    const cancelled = transaction('payment', 'CANCELED');
    await assert.rejects(
      actionsFor({ _id: 'payment', transactionId: cancelled.hex }).confirm(),
      (error: Error) => error.cause === PaymentError.NOT_CAPTURABLE,
    );
  });

  it('cancels only the authorizations of its own order payment, once', async () => {
    const foreign = transaction('other', 'AUTHORIZED');
    assert.equal(await actionsFor({ _id: 'payment', transactionId: foreign.hex }).cancel(), false);
    assert.equal(foreign.saferpay.Status, 'AUTHORIZED');

    const own = transaction('payment', 'AUTHORIZED');
    const cancel = () => actionsFor({ _id: 'payment', transactionId: own.hex }).cancel();
    assert.deepEqual([await cancel(), await cancel()], [true, true]);
    assert.deepEqual(
      cancels.filter((id) => id === own.saferpay.Id),
      [own.saferpay.Id],
    );
  });

  it('hands the notification to core and tells whether the authorization pays an order', async () => {
    const { hex } = transaction('payment', 'AUTHORIZED');
    const checkoutOrRelease = mock.fn(async () => ({ releasedBecause: 'Not enough units left' }));
    const url = new URL('https://shop.example/payment/saferpay/webhook');
    url.searchParams.set('orderPaymentId', 'payment');
    url.searchParams.set('signature', await buildSignature(hex, 'payment'));
    url.searchParams.set('transactionId', hex);

    const response = await saferpayWebhookHandler(new Request(url), {
      modules: {
        ...modules,
        orders: { payments: { findOrderPayment: async () => ({ _id: 'payment', orderId: 'order' }) } },
      },
      services: { orders: { checkoutOrRelease } },
    } as any);

    assert.equal(response.status, 200);
    assert.equal((await response.json()).message, 'payment released: Not enough units left');
    const [, { transactionId, paymentContext, paysOrder }] = checkoutOrRelease.mock.calls[0]
      .arguments as any;
    assert.deepEqual([transactionId, paymentContext], [hex, { transactionId: hex }]);
    const orderOf = (amount: number) => ({ ...order, calculation: [{ category: 'ITEMS', amount }] });
    assert.deepEqual([await paysOrder(orderOf(1000)), await paysOrder(orderOf(2000))], [true, false]);
  });
});
