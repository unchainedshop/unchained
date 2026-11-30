import assert from 'node:assert/strict';
import { it } from 'node:test';
import { GraphQLError } from 'graphql';
import { orderStatusChangeError } from './orderStatusChangeError.ts';

it('names the reason a status change failed', () => {
  const error = orderStatusChangeError(
    new Error('Payment intent pi_1 can no longer be captured (canceled)'),
    'order-1',
  );
  assert.equal(error.message, 'Payment intent pi_1 can no longer be captured (canceled)');
  assert.equal(error.extensions.code, 'OrderStatusChangeError');
  assert.equal(error.extensions.orderId, 'order-1');
});

it('keeps lock conflicts and errors that already are GraphQL errors', () => {
  const locked = orderStatusChangeError(new Error('locked', { cause: 'LOCKED' }), 'order-1');
  assert.equal(locked.extensions.code, 'OrderLockedError');
  const graphQLError = new GraphQLError('Not authorized');
  assert.equal(orderStatusChangeError(graphQLError, 'order-1'), graphQLError);
});
