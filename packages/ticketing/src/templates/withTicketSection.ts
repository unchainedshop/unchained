import type { TemplateResolver } from '@unchainedshop/core';
import { ProductType } from '@unchainedshop/core-products';
import type { TicketingAPI } from '../index.ts';
import { getTicketEventDetails } from '../event-details.ts';
import { findTicketCategoryTitle } from '../ticket-details.ts';
import { buildTicketsPdfUrl } from '../ticket-delivery.ts';
import { readAttendeeName } from '../warehousing/ticket/adapter.ts';

interface OrderConfirmationParams {
  orderId: string;
  locale: string;
}

async function describeTickets(
  { orderId, locale: localeName }: OrderConfirmationParams,
  api: TicketingAPI,
) {
  const { modules } = api;
  const locale = new Intl.Locale(localeName);
  const tickets: string[] = [];
  for (const position of await modules.orders.positions.findOrderPositions({ orderId })) {
    const product = await modules.products.findProduct({ productId: position.productId });
    if (product?.type !== ProductType.TOKENIZED_PRODUCT) continue;
    const { startsAt, location } = getTicketEventDetails(product);
    if (!startsAt) continue;
    const texts = await modules.products.texts.findLocalizedText({ productId: product._id, locale });
    const category = await findTicketCategoryTitle(product, api, { locale });
    const attendees = Array.from({ length: position.quantity }, (_, index) =>
      readAttendeeName({ orderPosition: position, index }),
    ).filter(Boolean);
    tickets.push(
      [
        `${position.quantity} × ${[texts?.title || product._id, category].filter(Boolean).join(', ')}`,
        [startsAt.toLocaleString(locale.baseName, { dateStyle: 'medium', timeStyle: 'short' }), location]
          .filter(Boolean)
          .join(', '),
        attendees.length ? `Attendees: ${attendees.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }
  if (!tickets.length) return null;
  const pdfUrl = await buildTicketsPdfUrl(orderId, api);
  return ['Your tickets:', ...tickets, pdfUrl ? `Print your tickets: ${pdfUrl}` : '']
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Extends an ORDER_CONFIRMATION resolver: its e-mails list the tickets of the order with their date,
 * location, category and attendees, and link the tickets PDF when a PDF renderer is registered.
 */
export const withTicketSection =
  (resolve: TemplateResolver<OrderConfirmationParams>): TemplateResolver<OrderConfirmationParams> =>
  async (params, context) => {
    const messages = await resolve(params, context);
    if (!messages.some(({ type }) => type === 'EMAIL')) return messages;
    const tickets = await describeTickets(params, context);
    if (!tickets) return messages;
    return messages.map((message) =>
      message.type === 'EMAIL' && typeof message.input?.text === 'string'
        ? {
            ...message,
            input: { ...message.input, text: `${message.input.text.trimEnd()}\n\n${tickets}\n` },
          }
        : message,
    );
  };
