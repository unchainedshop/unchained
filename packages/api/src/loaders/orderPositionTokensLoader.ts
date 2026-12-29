import type { UnchainedCore } from '@unchainedshop/core';
import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import DataLoader from 'dataloader';

export default (unchainedAPI: UnchainedCore) =>
  new DataLoader<{ orderPositionId: string; userId?: string }, TokenSurrogate[]>(
    async (queries) => {
      const orderPositionIds = [...new Set(queries.map((q) => q.orderPositionId).filter(Boolean))];

      const tokens = await unchainedAPI.modules.warehousing.findTokens({
        orderPositionId: { $in: orderPositionIds },
      });

      const tokensMap: Record<string, TokenSurrogate[]> = Object.create(null);
      for (const token of tokens) {
        if (!tokensMap[token.orderPositionId]) {
          tokensMap[token.orderPositionId] = [token];
        } else {
          tokensMap[token.orderPositionId].push(token);
        }
      }

      return queries.map(({ orderPositionId, userId }) =>
        (tokensMap[orderPositionId] || []).filter((token) => !userId || token.userId === userId),
      );
    },
    { cache: false },
  );
