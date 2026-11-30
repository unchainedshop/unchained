import { GraphQLError } from 'graphql';
import { OrderLockedError, OrderStatusChangeError } from '../errors.ts';

export const orderStatusChangeError = (error: any, orderId: string) => {
  if (error?.cause === 'LOCKED') return new OrderLockedError({ orderId });
  if (error instanceof GraphQLError) return error;
  return new OrderStatusChangeError({
    orderId,
    detailCode: error?.cause ?? error?.name,
    message: error?.message,
  });
};
