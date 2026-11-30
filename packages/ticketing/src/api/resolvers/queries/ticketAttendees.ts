import { log } from '@unchainedshop/logger';
import type { TicketingContext } from '../../../index.ts';

const MAX_ATTENDEES = 200;

export default async function ticketAttendees(
  _root: never,
  {
    productIds,
    queryString,
    limit,
    offset,
  }: {
    productIds: string[];
    queryString?: string | null;
    limit?: number | null;
    offset?: number | null;
  },
  context: TicketingContext,
) {
  log('query ticketAttendees', { userId: context.userId, productIds });
  return context.modules.passes.findAttendees(
    productIds,
    queryString?.trim() ?? '',
    Math.min(Math.max(limit ?? 100, 1), MAX_ATTENDEES),
    Math.max(offset ?? 0, 0),
  );
}
