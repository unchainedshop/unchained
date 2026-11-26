[![npm version](https://img.shields.io/npm/v/@unchainedshop/core-filters.svg)](https://npmjs.com/package/@unchainedshop/core-filters)
[![License: EUPL-1.2](https://img.shields.io/badge/License-EUPL--1.2-blue.svg)](https://opensource.org/licenses/EUPL-1.2)

# @unchainedshop/core-filters

Filter and search module for the Unchained Engine. Provides product filtering, faceted search, and filter option management.

## Installation

```bash
npm install @unchainedshop/core-filters
```

## Usage

The platform initializes this module as `platform.unchainedAPI.modules.filters`.

```typescript
const { filters } = platform.unchainedAPI.modules;
const availableFilters = await filters.findFilters({});
```

Filter adapters determine product membership and search behavior. The product ids of each filter live in the cache adapter of `@unchainedshop/cache`, in memory or in Redis.

See the [search and filtering guide](https://docs.unchained.shop/guides/search-and-filtering), [product id cache](https://docs.unchained.shop/platform-configuration/modules/filters#product-id-cache), [public exports](src/filters-index.ts), and [module implementation](src/module/configureFiltersModule.ts).

## License

EUPL-1.2
