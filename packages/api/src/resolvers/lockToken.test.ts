import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Context } from '../context.ts';
import { lockToken } from './lockToken.ts';

const contextFor = (reads: unknown[], events: string[]) =>
  ({
    modules: {
      warehousing: { findToken: async () => reads.shift() },
      orders: { acquireLock: async () => ({ release: async () => events.push('release') }) },
    },
  }) as unknown as Context;

describe('lockToken', () => {
  it('holds the token lock until the token is disposed', async () => {
    const events: string[] = [];
    const token = { _id: 'token-id', userId: 'giver' };

    {
      await using lockedToken = await lockToken(contextFor([token, token], events), 'token-id');
      events.push(`write ${lockedToken._id}`);
    }
    assert.deepEqual(events, ['write token-id', 'release']);
  });

  it('rejects a token that changed hands while waiting for the lock and releases the lock', async () => {
    const events: string[] = [];
    const context = contextFor(
      [
        { _id: 'token-id', userId: 'giver' },
        { _id: 'token-id', userId: 'recipient', ownershipVersion: 1 },
      ],
      events,
    );

    await assert.rejects(lockToken(context, 'token-id'), {
      extensions: { code: 'TokenWrongStatusError', tokenId: 'token-id' },
    });
    assert.deepEqual(events, ['release']);
  });
});
