import { WarehousingProviderType } from '@unchainedshop/core-warehousing';
import { type WarehousingContext, WarehousingDirector } from '../directors/index.ts';
import type { Modules } from '../modules.ts';
import { supportedWarehousingProvidersService } from './supportedWarehousingProviders.ts';

export async function tokenIssuersService(this: Modules, context: WarehousingContext) {
  const issuers = (await supportedWarehousingProvidersService.call(this, context)).filter(
    ({ type }) => type === WarehousingProviderType.VIRTUAL,
  );
  const issuerId = context.token?.warehousingProviderId;
  const issuer = issuerId && (await this.warehousing.allProviders()).find(({ _id }) => _id === issuerId);
  if (!issuer || !WarehousingDirector.getAdapter(issuer.adapterKey)) return issuers;
  return [issuer, ...issuers.filter(({ _id }) => _id !== issuerId)];
}
