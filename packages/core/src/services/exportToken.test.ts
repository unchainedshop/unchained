import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import type { Modules } from '../modules.ts';
import { exportTokenService } from './exportToken.ts';

const exportTicket = (lockedToken: Partial<TokenSurrogate>) => {
  const events: string[] = [];
  const modules = {
    orders: {
      acquireLock: async (tokenId: string, identifier: string) => {
        events.push(`lock ${identifier}:${tokenId}`);
        return { [Symbol.asyncDispose]: async () => events.push('release') };
      },
    },
    warehousing: { findToken: async () => lockedToken },
    worker: {
      addWorkIfNotExists: async ({ input }: { input: { token: TokenSurrogate } }) =>
        events.push(`export ${input.token._id}`),
    },
  } as unknown as Modules;
  const result = exportTokenService.call(modules, {
    token: { _id: 'ticket', userId: 'holder' } as TokenSurrogate,
    quantity: 1,
    recipientWalletAddress: 'wallet',
  });
  return { result, events };
};

describe('exportTokenService', () => {
  it('queues the export under the token lock', async () => {
    const { result, events } = exportTicket({ _id: 'ticket', userId: 'holder' });
    assert.equal((await result)?._id, 'ticket');
    assert.deepEqual(events, ['lock token:ticket', 'export ticket', 'release']);
  });

  it('refuses a token that changed hands while it waited for the lock', async () => {
    const { result, events } = exportTicket({ _id: 'ticket', userId: 'recipient', ownershipVersion: 1 });
    assert.equal(await result, null);
    assert.deepEqual(events, ['lock token:ticket', 'release']);
  });
});
