import type { UnchainedCore } from '@unchainedshop/core';
import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import DataLoader from 'dataloader';

export default (unchainedAPI: UnchainedCore) =>
  new DataLoader<{ tokenId: string }, TokenSurrogate | null>(
    async (queries) => {
      const tokenIds = [...new Set(queries.map((q) => q.tokenId).filter(Boolean))];

      const tokens = await unchainedAPI.modules.warehousing.findTokens({ _id: { $in: tokenIds } });

      const tokenMap: Record<string, TokenSurrogate> = {};
      for (const token of tokens) {
        tokenMap[token._id] = token;
      }

      return queries.map((q) => tokenMap[q.tokenId] || null);
    },
    { cache: false },
  );
