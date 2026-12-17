import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { RendererTypes, getRenderer, registerRenderer } from '../template-registry.ts';
import { withTicketSection } from './withTicketSection.ts';

describe('withTicketSection', () => {
  const slot = '2026-10-01T18:00:00.000Z';
  const when = new Date(slot).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });
  const products: Record<string, any> = {
    event: {
      _id: 'event',
      type: 'TOKENIZED_PRODUCT',
      meta: { slot, location: 'Main stage', category: 'Balcony' },
    },
    nft: { _id: 'nft', type: 'TOKENIZED_PRODUCT', meta: {} },
    merch: { _id: 'merch', type: 'SIMPLE_PRODUCT' },
  };
  const context = (positions: any[]) =>
    ({
      modules: {
        orders: { positions: { findOrderPositions: async () => positions } },
        products: {
          findProduct: async ({ productId }: { productId: string }) => products[productId] ?? null,
          findProducts: async () => [],
          texts: { findLocalizedText: async () => ({ title: 'Premiere' }) },
        },
        passes: { buildMagicKey: async () => 'magic' },
      },
    }) as any;
  const confirmation = withTicketSection(async () => [
    {
      type: 'EMAIL',
      input: { from: 'Shop', to: 'buyer@example.com', subject: 'Order 1', text: 'Thank you.\n' },
    },
    { type: 'TWILIO', input: { from: 'Shop', to: '+41000000000', text: 'Thank you.' } },
  ]);
  const params = { template: 'ORDER_CONFIRMATION', orderId: 'order', locale: 'en' };

  const withoutPdfRenderer = async (run: () => Promise<void>) => {
    const previous = getRenderer(RendererTypes.ORDER_PDF);
    registerRenderer(RendererTypes.ORDER_PDF, null);
    try {
      await run();
    } finally {
      registerRenderer(RendererTypes.ORDER_PDF, previous ?? null);
    }
  };

  test('the e-mail lists the tickets with date, location, category and attendees', () =>
    withoutPdfRenderer(async () => {
      const [email, sms] = await confirmation(
        params,
        context([
          {
            _id: 'seats',
            productId: 'event',
            quantity: 3,
            configuration: [{ key: 'attendees', value: 'Ada Lovelace, , Alan Turing' }],
          },
          { _id: 'shirt', productId: 'merch', quantity: 1 },
          { _id: 'token', productId: 'nft', quantity: 1 },
        ]),
      );
      assert.equal(
        email.input.text,
        `Thank you.\n\nYour tickets:\n\n3 × Premiere, Balcony\n${when}, Main stage\nAttendees: Ada Lovelace, Alan Turing\n`,
      );
      assert.equal(sms.input.text, 'Thank you.');
    }));

  test('the e-mail links the tickets PDF when a PDF renderer is registered', async () => {
    const previous = getRenderer(RendererTypes.ORDER_PDF);
    registerRenderer(RendererTypes.ORDER_PDF, async () => Readable.from(['%PDF-1.4 stub']));
    try {
      const [email] = await confirmation(
        params,
        context([{ _id: 'seats', productId: 'event', quantity: 1 }]),
      );
      assert.match(
        email.input.text,
        /\n\nPrint your tickets: http\S+\?orderId=order&otp=magic\n$/,
        email.input.text,
      );
    } finally {
      registerRenderer(RendererTypes.ORDER_PDF, previous ?? null);
    }
  });

  test('orders without tickets keep their e-mail', () =>
    withoutPdfRenderer(async () => {
      const [email] = await confirmation(
        params,
        context([{ _id: 'shirt', productId: 'merch', quantity: 1 }]),
      );
      assert.equal(email.input.text, 'Thank you.\n');
    }));
});
