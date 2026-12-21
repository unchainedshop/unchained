import type { AssortmentLink } from '@unchainedshop/core-assortments';
import { log } from '@unchainedshop/logger';
import {
  AssortmentNotFoundError,
  CyclicAssortmentLinkNotSupportedError,
  InvalidIdError,
} from '../../../errors.ts';
import type { Context } from '../../../context.ts';

export default async function addAssortmentLink(
  root: never,
  { parentAssortmentId, childAssortmentId, ...assortmentLink }: AssortmentLink,
  { modules, userId }: Context,
) {
  log(`mutation addAssortmentLink ${parentAssortmentId} -> ${childAssortmentId}`, { userId });
  if (!parentAssortmentId) throw new InvalidIdError({ parentAssortmentId });
  if (!childAssortmentId) throw new InvalidIdError({ childAssortmentId });

  if (
    !(await modules.assortments.assortmentExists({
      assortmentId: parentAssortmentId,
    }))
  )
    throw new AssortmentNotFoundError({
      assortmentId: parentAssortmentId,
    });

  if (
    !(await modules.assortments.assortmentExists({
      assortmentId: childAssortmentId,
    }))
  )
    throw new AssortmentNotFoundError({
      assortmentId: childAssortmentId,
    });
  try {
    const result = await modules.assortments.links.create({
      parentAssortmentId,
      childAssortmentId,
      ...assortmentLink,
    });
    return result;
  } catch (e) {
    if (e?.cause === 'CYCLIC_GRAPH_NOT_SUPPORTED')
      throw new CyclicAssortmentLinkNotSupportedError({ parentAssortmentId, childAssortmentId });
    throw e;
  }
}
