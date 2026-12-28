import { log } from '@unchainedshop/logger';
import type { OrderQuery } from '@unchainedshop/core-orders';
import type { Context } from '../../../context.ts';

export default async function ordersCount(
  root: never,
  params: OrderQuery,
  { modules, userId }: Context,
) {
  log(`query ordersCount: ${params.includeCarts ? 'includeCart' : ''}`, { userId });
  return modules.orders.count(params);
}
