import type { Context } from '@unchainedshop/api';
import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import { timingSafeStringEqual } from '@unchainedshop/utils';
import { TicketAccessKeyInvalidError } from '../errors.ts';

/**
 * The access key depends on the current holder, so a QR code issued before a transfer no longer
 * matches. Typed codes (serials, names) carry no key and rely on the staff member's judgement.
 */
export async function assertTicketAccessKey(
  token: TokenSurrogate,
  accessKey: string | null | undefined,
  { modules }: Pick<Context, 'modules'>,
) {
  if (accessKey === undefined || accessKey === null) return;
  if (await timingSafeStringEqual(accessKey, await modules.warehousing.buildAccessKeyFromToken(token))) {
    return;
  }
  throw new TicketAccessKeyInvalidError({ tokenId: token._id, productId: token.productId });
}
