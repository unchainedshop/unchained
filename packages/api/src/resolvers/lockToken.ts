import type { Context } from '../context.ts';
import { TokenNotFoundError, TokenWrongStatusError } from '../errors.ts';

export async function lockToken({ modules }: Context, tokenId: string) {
  const token = await modules.warehousing.findToken({ tokenId });
  if (!token) throw new TokenNotFoundError({ tokenId });
  const lock = await modules.orders.acquireLock(tokenId, 'token');
  try {
    const lockedToken = await modules.warehousing.findToken({ tokenId });
    if (!lockedToken || lockedToken.ownershipVersion !== token.ownershipVersion) {
      throw new TokenWrongStatusError({ tokenId });
    }
    return Object.assign(lockedToken, { [Symbol.asyncDispose]: lock.release });
  } catch (error) {
    await lock.release();
    throw error;
  }
}
