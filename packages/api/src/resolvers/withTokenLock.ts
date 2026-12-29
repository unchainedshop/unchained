import type { GraphQLFieldResolver } from 'graphql';
import type { Context } from '../context.ts';

type TokenMutation = GraphQLFieldResolver<never, Context, { tokenId: string }>;

export const withTokenLock =
  (resolver: TokenMutation): TokenMutation =>
  async (root, params, context, info) => {
    await using lock = await context.modules.orders.acquireLock(params.tokenId, 'token');
    return await resolver(root, params, context, info);
  };
