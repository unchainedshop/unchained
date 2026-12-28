import { log } from '@unchainedshop/logger';
import type { SortOption } from '@unchainedshop/utils';
import type { OrderQuery } from '@unchainedshop/core-orders';
import type { Context } from '../../../context.ts';

export default async function orders(
  root: never,
  params: OrderQuery & { limit?: number; offset?: number; sort?: SortOption[] },
  { modules, userId }: Context,
) {
  log(`query orders: ${params.limit} ${params.offset}  ${params.queryString || ''}`, { userId });
  return modules.orders.findOrders(params);
}
