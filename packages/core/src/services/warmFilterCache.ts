import type { Modules } from '../modules.ts';
import { FilterDirector } from '../core-index.ts';

export async function warmFilterCacheService(this: Modules) {
  const filters = await this.filters.findFilters({ includeInactive: true });
  for (const filter of filters) await FilterDirector.cachedProductIdMap(filter, { modules: this });
}
