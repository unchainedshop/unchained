import { afterEach, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveEventCancelledTemplate } from './resolveEventCancelledTemplate.ts';
import { resolveTicketCancelledTemplate } from './resolveTicketCancelledTemplate.ts';

const ENV_KEYS = ['EMAIL_FROM', 'EMAIL_WEBSITE_NAME', 'EMAIL_WEBSITE_URL'];
// Hooks stay inside this suite: at the top level they would wrap every test of a shared-process run
describe('cancellation templates', () => {
  let savedEnv: Record<string, string | undefined>;
  beforeEach(() => {
    savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  });
  afterEach(() => {
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const slot = '2026-10-01T18:00:00.000Z';
  const eventText = `(${new Date(slot).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })} at Main stage)`;

  const context = (product: any) =>
    ({
      modules: {
        users: {
          findUserById: async () => ({
            _id: 'buyer',
            lastContact: { emailAddress: 'buyer@example.com' },
          }),
          primaryEmail: () => null,
          userLocale: () => new Intl.Locale('en'),
        },
        products: {
          findProduct: async () => product,
          texts: { findLocalizedText: async () => ({ title: 'Premiere' }) },
        },
        warehousing: { findToken: async () => ({ _id: 'ticket', productId: 'event' }) },
        currencies: { findCurrency: async ({ isoCode }) => ({ isoCode, decimals: 0 }) },
        orders: {
          findOrder: async ({ orderId }: { orderId: string }) =>
            ({
              'walk-in': { _id: 'walk-in', contact: { emailAddress: 'walk-in@example.com' } },
              anonymous: { _id: 'anonymous', contact: { emailAddress: null } },
            })[orderId] ?? null,
        },
      },
    }) as any;

  const eventWithDetails = {
    _id: 'event',
    meta: { slot, location: 'Main stage' },
    tokenization: { supply: 10, ercMetadataProperties: { location: 'Not the venue' } },
  };

  test('cancellation e-mails describe the event from its event details', async () => {
    for (const [resolve, params] of [
      [resolveEventCancelledTemplate, { productId: 'event', userId: 'buyer' }],
      [resolveTicketCancelledTemplate, { tokenId: 'ticket', userId: 'buyer' }],
    ] as const) {
      const [message] = await (resolve as any)(params, context(eventWithDetails));
      assert.ok(message.input.text.includes(eventText), message.input.text);
      assert.equal(message.input.to, 'buyer@example.com');
    }
  });

  test('a cancelled ticket is named by its category and attendee', async () => {
    const api = context({ ...eventWithDetails, meta: { ...eventWithDetails.meta, category: 'adult' } });
    api.modules.products.findProducts = async () => [];
    api.modules.warehousing.findToken = async () => ({
      _id: 'ticket',
      productId: 'event',
      meta: { attendeeName: ' Ada Lovelace ' },
    });
    const [message] = await resolveTicketCancelledTemplate({ tokenId: 'ticket', userId: 'buyer' }, api);
    assert.ok(
      message.input.text.includes(
        `Your ticket for "Premiere, adult" ${eventText}, issued to Ada Lovelace, has been cancelled.`,
      ),
      message.input.text,
    );
  });

  test('cancellation e-mails show the credit in its currency', async () => {
    const credit = { discountCode: 'CODE', discountAmount: 4000, discountCurrencyCode: 'JPY' };
    for (const [resolve, params] of [
      [resolveEventCancelledTemplate, { productId: 'event', userId: 'buyer', ...credit }],
      [resolveTicketCancelledTemplate, { tokenId: 'ticket', userId: 'buyer', ...credit }],
    ] as const) {
      const [message] = await (resolve as any)(params, context(eventWithDetails));
      assert.match(message.input.text, /worth JPY\s4,000:/);
    }
  });

  test('the sender is read from the environment when the e-mail is built', async () => {
    process.env.EMAIL_FROM = 'tickets@theater.example';
    process.env.EMAIL_WEBSITE_NAME = 'Theater';
    process.env.EMAIL_WEBSITE_URL = 'https://theater.example';
    for (const [resolve, params] of [
      [resolveEventCancelledTemplate, { productId: 'event', userId: 'buyer' }],
      [resolveTicketCancelledTemplate, { tokenId: 'ticket', userId: 'buyer' }],
    ] as const) {
      const [message] = await (resolve as any)(params, context(eventWithDetails));
      assert.deepStrictEqual(message.input.from, {
        name: 'Theater',
        address: 'tickets@theater.example',
      });
      assert.ok(message.input.text.endsWith('Theater\nhttps://theater.example\n'));
    }
  });

  test('a ticket with an order is mailed to the order contact only, never to its owner', async () => {
    for (const [resolve, params] of [
      [resolveEventCancelledTemplate, { productId: 'event' }],
      [resolveTicketCancelledTemplate, { tokenId: 'ticket' }],
    ] as const) {
      const toWalkIn = await (resolve as any)(
        { ...params, userId: 'buyer', orderId: 'walk-in' },
        context(eventWithDetails),
      );
      assert.equal(toWalkIn[0].input.to, 'walk-in@example.com');
      const withoutAddress = await (resolve as any)(
        { ...params, userId: 'buyer', orderId: 'anonymous' },
        context(eventWithDetails),
      );
      assert.deepEqual(withoutAddress, [], 'not the address the operator used last');
      const exported = await (resolve as any)(
        { ...params, orderId: 'walk-in' },
        context(eventWithDetails),
      );
      assert.equal(exported[0].input.to, 'walk-in@example.com', 'a ticket without owner');
    }
  });
});
