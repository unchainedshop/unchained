import type { OrderQuery } from '@unchainedshop/core-orders';
import type { Context } from '../../../../context.ts';
import { getNormalizedOrderDetails } from '../../../utils/getNormalizedOrderDetails.ts';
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
    paymentStatus,
    deliveryStatus,
    dateRange,
  } = params;

  const [paymentProvidersOfTypes, deliveryProvidersOfTypes] = await Promise.all([
    Promise.all(
      paymentProviderTypes.map((type) =>
        modules.payment.paymentProviders.findProviders({ type, includeDeleted: true }),
      ),
    ),
    Promise.all(
      deliveryProviderTypes.map((type) =>
        modules.delivery.findProviders({ type, includeDeleted: true }),
      ),
    ),
  ]);
  const query = {
    queryString,
    includeCarts,
    status,
    dateRange,
    paymentProviderIds: [...paymentProviderIds, ...paymentProvidersOfTypes.flat().map(({ _id }) => _id)],
    deliveryProviderIds: [
      ...deliveryProviderIds,
      ...deliveryProvidersOfTypes.flat().map(({ _id }) => _id),
    ],
    paymentStatus,
    deliveryStatus,
  } as OrderQuery;
  if (
    (paymentProviderTypes.length && !query.paymentProviderIds?.length) ||
    (deliveryProviderTypes.length && !query.deliveryProviderIds?.length)
  ) {
    return { orders: [] };
  }
  const orders = await modules.orders.findOrders({ ...query, limit, offset, sort });

  return {
    orders: await Promise.all(
      orders?.map(async ({ _id }) => getNormalizedOrderDetails({ orderId: _id }, context)),
    ),
  };
}
