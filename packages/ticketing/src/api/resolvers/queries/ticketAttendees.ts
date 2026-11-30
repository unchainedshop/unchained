import type { Context } from '@unchainedshop/api';
import { ProductStatus, type Product } from '@unchainedshop/core-products';
import type { TicketingContext } from '../../../index.ts';
import { isTicketEvent, isTicketEventInScope } from '../../roles.ts';

export async function canReadGateEvent(
  product: Product | null | undefined,
  context: Context,
  roster = false,
) {
  if (
    !isTicketEvent(product) ||
    product.status === ProductStatus.DELETED ||
    !(await isTicketEventInScope(product, context))
  )
    return false;
  const args: [Product, { productId: string }] = [product, { productId: product._id }];
  return (
    (await context.roles?.userHasPermission(context, 'gateControl', args)) &&
    (!roster || (await context.roles?.userHasPermission(context, 'viewTokens', args)))
  );
}

export async function visibleGateEventIds(productIds: string[], context: Context, roster = false) {
  const ids = [...new Set(productIds)];
  const visible = await Promise.all(
    ids.map(async (productId) =>
      canReadGateEvent(await context.loaders.productLoader.load({ productId }), context, roster),
    ),
  );
  return ids.filter((_, index) => visible[index]);
}

export default async function ticketAttendees(
  _root: unknown,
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
  if (limit != null && limit <= 0) return { tickets: [], hasMore: false };
  const ids = await visibleGateEventIds(productIds, context, true);
  if (!ids.length) return { tickets: [], hasMore: false };
  return context.modules.passes.findAttendees(
    ids,
    queryString?.trim() ?? '',
    Math.min(limit ?? 100, 200),
    Math.max(offset ?? 0, 0),
    async (userId) => {
      const buyer = await context.loaders.userLoader.load({ userId });
      return Boolean(
        buyer && (await context.roles?.userHasPermission(context, 'viewUserPublicInfos', [buyer, {}])),
      );
    },
  );
}
