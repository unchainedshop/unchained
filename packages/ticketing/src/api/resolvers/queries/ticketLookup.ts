import type { Context } from '@unchainedshop/api';
import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import { log } from '@unchainedshop/logger';
import { timingSafeStringEqual } from '@unchainedshop/utils';
import { TicketAccessKeyInvalidError } from '../../errors.ts';
import { canWorkWithTicketEvent } from '../../roles.ts';
import { parseTicketScanPayload } from '../../../scan-payload.ts';

const MAX_LOOKUP_RESULTS = 100;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Resolves a code typed or scanned at the gate to tickets: a token id (bare or inside a ticket QR
 * code), a serial or an attendee name within productId, or an order number. Serials repeat across
 * events and names are only meaningful within one, so both need productId. Cancelled and redeemed
 * tickets are returned as well. gateControl decides on productId; token ids and order numbers
 * only query the tickets of events the viewer may work with. A ticket QR code whose access key does
 * not match its ticket is refused with TicketAccessKeyInvalidError, like scanTicket does.
 */
export default async function ticketLookup(
  _root: never,
  { code, productId, limit = 10 }: { code: string; productId?: string | null; limit?: number | null },
  context: Context,
): Promise<TokenSurrogate[]> {
  const { modules, loaders, userId } = context;
  log('query ticketLookup', { userId, productId });
  const text = code?.trim();
  if (!text) return [];
  const max = Math.min(Math.max(limit ?? 10, 1), MAX_LOOKUP_RESULTS);

  const isVisible = async (eventId: string) =>
    canWorkWithTicketEvent(await loaders.productLoader.load({ productId: eventId }), context);

  // A token id identifies exactly one ticket, whatever else the code might match.
  const payload = parseTicketScanPayload(text);
  const ticket = payload && (await modules.warehousing.findToken({ tokenId: payload.tokenId }));
  if (ticket) {
    if (!(await isVisible(ticket.productId))) return [];
    if (
      payload.accessKey &&
      !(await timingSafeStringEqual(
        payload.accessKey,
        await modules.warehousing.buildAccessKeyFromToken(ticket),
      ))
    ) {
      throw new TicketAccessKeyInvalidError({ tokenId: ticket._id, productId: ticket.productId });
    }
    return [ticket];
  }

  const candidates: TokenSurrogate[] = [];
  if (productId) {
    candidates.push(
      ...(await modules.warehousing.findTokens(
        { productId, tokenSerialNumber: text.replace(/^#/, '') },
        { limit: max },
      )),
    );
  }
  const order = await modules.orders.findOrder({ orderNumber: text });
  if (order) {
    const positions = await modules.orders.positions.findOrderPositions({ orderId: order._id });
    if (positions.length) {
      // An exchanged ticket keeps its order position but belongs to the event it moved to.
      const orderPositionId = { $in: positions.map(({ _id }) => _id) };
      const tokens = await modules.warehousing.findTokens(
        { orderPositionId },
        { projection: { productId: 1 } },
      );
      const eventIds = [...new Set(tokens.map((token) => token.productId))];
      const visible = await Promise.all(eventIds.map(isVisible));
      candidates.push(
        ...(await modules.warehousing.findTokens(
          { orderPositionId, productId: { $in: eventIds.filter((_, index) => visible[index]) } },
          { limit: max, sort: { _id: 1 } },
        )),
      );
    }
  }
  if (productId) {
    // The attendee name is what the ticket issuer's ticketMeta hook stored, never user data.
    candidates.push(
      ...(await modules.warehousing.findTokens(
        { productId, 'meta.attendeeName': { $regex: escapeRegExp(text), $options: 'i' } },
        { limit: max, sort: { 'meta.attendeeName': 1, _id: 1 } },
      )),
    );
  }

  return [...new Map(candidates.map((token) => [token._id, token])).values()].slice(0, max);
}
