import { type WarehousingContext, WarehousingDirector } from '../directors/index.ts';
import type { Modules } from '../modules.ts';

export async function supportedWarehousingProvidersService(this: Modules, params: WarehousingContext) {
  return WarehousingDirector.supportedProviders(params, { modules: this });
}
