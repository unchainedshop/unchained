import type { OrderQuery } from '@unchainedshop/core-orders';
import type { Context } from '../../../../context.ts';
import { getNormalizedOrderDetails } from '../../../utils/getNormalizedOrderDetails.ts';
import { resolveOrderFilters } from '../../../utils/orderFilters.ts';
import type { Params } from '../schemas.ts';

export default async function listOrders(context: Context, params: Params<'LIST'>) {
  const { modules } = context;
  const {
    limit = 10,
    offset = 0,
    includeCarts = false,
    queryString,
    status,
    sort,
    paymentProviderTypes = [],
    deliveryProviderTypes = [],
    paymentProviderIds = [],
    deliveryProviderIds = [],
    dateRange,
  } = params;

  const filters = await resolveOrderFilters(modules, {
    paymentProviderIds: [...paymentProviderIds, ...paymentProviderTypes],
    deliveryProviderIds: [...deliveryProviderIds, ...deliveryProviderTypes],
  });

  if (!filters) {
    return { orders: [] };
  }

  const query = {
    queryString,
    includeCarts,
    status,
    dateRange,
    ...filters,
  } as OrderQuery;
  const orders = await modules.orders.findOrders({ ...query, limit, offset, sort });

  return {
    orders: await Promise.all(
      orders?.map(async ({ _id }) => getNormalizedOrderDetails({ orderId: _id }, context)),
    ),
  };
}
