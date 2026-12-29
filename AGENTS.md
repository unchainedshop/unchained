# AGENTS.md

Instructions for AI coding agents working in this repository (Unchained Engine, an open-source headless e-commerce framework for Node.js). Docs: https://docs.unchained.shop (all docs in one file: https://docs.unchained.shop/llms-full.txt).

## Essential Commands

### Development
```bash
npm install          # Install all dependencies (uses npm workspaces)
npm run dev          # Start development with hot-reload (runs kitchensink example + admin-ui + watches packages)
npm run build        # Clean/rebuild TypeScript projects (including examples) and build the Admin UI
npm run dev:watch    # Watch mode for TypeScript compilation across all packages
```

### Testing
```bash
npm run test                    # Run all tests (unit + integration)
npm run test:run:unit       # Run unit tests only (uses node --test in packages/)
npm run test:run:integration # Run integration tests (platform started by tests/setup.js)
npm run test:stripe         # Run the Stripe plugin tests against the sandbox whose STRIPE_SECRET (sk_test_…) is in .env.stripe
node --no-warnings --env-file .env.tests --env-file-if-exists=.env --test-isolation=none --test-force-exit --test-global-setup=tests/helpers.js --test --test-concurrency=1 path/to/test.ts  # Run a single integration test file (run from monorepo root directory)
node --test path/to/test.ts # Run a single unit test file
```

### Package-Level Commands
Package scripts vary; check the package's `package.json`. Typical commands are:
```bash
cd packages/[package-name]
npm run build       # Build specific package
npm run clean       # Clean build artifacts
node --test src/path/to/test.test.ts        # Run a unit test directly
node --test --watch src/path/to/test.test.ts # Watch a unit test
```

### Code Quality
```bash
npm run lint     # Lint and fix code (Oxlint + Prettier)
npx oxlint       # Lint without fixing
```

## Import Conventions

### Relative Imports
- **MUST** use `.ts` file extensions for all relative imports
- **MUST NOT** omit file extensions in relative imports

```typescript
// ✓ Correct
import { PaymentCredentialsCollection } from '../db/PaymentCredentialsCollection.ts';
import seed from './seed.ts';

// ✗ Incorrect
import { PaymentCredentialsCollection } from '../db/PaymentCredentialsCollection';
```

### Package Imports
- **MUST** use package name without extensions for workspace packages
- **MAY** import from package subpaths using package.json exports

```typescript
// ✓ Package imports
import { createLogger } from '@unchainedshop/logger';
import { startPlatform } from '@unchainedshop/platform';
```

### Rationale
- Native Node.js 26+ ESM TypeScript execution
- TypeScript config: `"allowImportingTsExtensions": true`, `"module": "NodeNext"`
- No compilation required for development/testing: `node --watch src/file.ts`, `node --test path/to/test.ts`

## Code Modification Practices

### Script Usage Constraints
- **DO NOT** create standalone scripts (e.g., Python, Node.js, custom executables) to modify code files
- **DO** use find-and-replace patterns that can be executed directly as sh/bash commands

```bash
# ✓ Acceptable - Direct bash/sh commands for find and replace
sed -i '' 's/oldPattern/newPattern/g' file.ts
find packages/ -name "*.ts" -exec sed -i '' 's/oldImport/newImport/g' {} +
grep -rl "pattern" packages/ | xargs sed -i '' 's/pattern/replacement/g'

# ✗ Not acceptable - Standalone scripts to modify code
node transform-code.js
python refactor.py
./custom-migration-script.sh
```

### Rationale
- Keeps modifications transparent and auditable
- Avoids introducing one-off tooling dependencies
- Ensures changes can be reviewed and understood at a glance
- Standard shell tools (sed, grep, find, awk) are universally available

### Type Definition Patterns
- **DO NOT** create standalone `types.ts` files for shared TypeScript types
- **DO** place types in the most coherent implementation file that can be accessed by all callers
- **EXCEPTION**: External API contract types (like payment gateway APIs) may use a dedicated types file within their module

```typescript
// ✓ Correct - Types defined in implementation file
// packages/core-orders/src/orders.ts
export interface Order { ... }
export type OrderStatus = 'pending' | 'confirmed' | 'shipped';

// ✗ Incorrect - Separate types file for internal types
// packages/core-orders/src/types.ts
export interface Order { ... }
```

## Architecture Overview

Unchained Engine is a modular e-commerce platform built as a monorepo with npm workspaces.

### Package Hierarchy
```
platform     → Highest level orchestration, combines all packages
    ↓
api          → GraphQL API layer with Express/Fastify adapters, GraphQL Yoga, MCP server
    ↓
core         → Business logic coordination, integrates all core-* modules
    ↓
core-*       → Domain-specific modules (users, products, orders, payments, delivery, etc.)
    ↓
infrastructure → Base utilities (mongodb, events, cache, logger, utils, roles)
```

### Key Packages
- **@unchainedshop/platform**: Complete engine bundle - the main entry point bundling api, core, plugins, and infrastructure
- **@unchainedshop/api**: GraphQL API with server adapters (Express, Fastify), MCP server integration, and stateless JWT authentication
- **@unchainedshop/core**: Orchestrates all core-* modules and provides cross-module services
- **@unchainedshop/plugins**: Built-in plugins (adapters, webhook routes, plugin DB modules) and the preset registration functions; directors and the plugin registry live in `@unchainedshop/core`
- **@unchainedshop/ticketing**: Event ticketing functionality
- **Infrastructure packages**: mongodb, events, cache, logger, utils, roles - foundational utilities used across all layers

### Plugin Architecture
The plugin system uses a Director/Adapter pattern:
- **Plugin registry** (`pluginRegistry` in `@unchainedshop/core`) holds all registered plugins and their adapters
- **Directors** (e.g., PaymentDirector, DeliveryDirector) select and invoke adapters; they look them up in the registry by the adapter's `adapterType`
- **Adapters** implement specific behaviors (e.g., Stripe payment adapter, GridFS file storage)
- **Explicit registration**: Plugins must be explicitly registered before platform startup; importing a plugin file never registers anything
- **Env at import time**: many plugins read their `process.env` configuration when their module is imported, so load environment variables before importing plugins

#### Plugin Registration Pattern
Plugins are registered explicitly before starting the platform. Use the named preset registration functions. `startPlatform` needs no `modules` argument for built-ins (core modules are defaulted internally):

```typescript
import { registerAllPlugins } from '@unchainedshop/plugins/presets/all';
import { startPlatform } from '@unchainedshop/platform';

// Register all plugins before starting platform
registerAllPlugins();

const platform = await startPlatform({});
```

Note: import preset and plugin subpaths WITHOUT a file extension — the package `exports` map (`"./presets/*": "./lib/presets/*.js"`) appends `.js` itself, so `presets/all.js` would resolve to `all.js.js` and fail.

#### Available Presets
- **base**: Essential plugins (Invoice payment, Post delivery, core pricing, workers) and the in-memory event emitter
  - Use `registerBasePlugins()` from `@unchainedshop/plugins/presets/base`
- **all**: base + crypto + Swiss tax presets plus the remaining payment gateways, filters and workers; needs the optional crypto peers (`@scure/*`, `@noble/*`)
  - Use `registerAllPlugins()` from `@unchainedshop/plugins/presets/all`
- **crypto**: Cryptocurrency plugins (Cryptopay, token minting, rate conversion)
  - Use `registerCryptoPlugins()` from `@unchainedshop/plugins/presets/crypto`
- **countries**: opt-in tax presets `registerSwissTaxPlugins`, `registerEuTaxPlugins`, `registerUkTaxPlugins`, `registerUsSalesTaxPlugins` from `@unchainedshop/plugins/presets/countries/{ch,eu,uk,us}`

Presets cannot exclude individual plugins; for a custom set, register the plugins individually (below).

#### Registering Individual Plugins
`Director.registerAdapter()` is removed in v5. Built-in plugins export an `IPlugin` object (named `XPlugin` and as default export) that bundles the adapter with its HTTP routes and DB module; the raw adapters are not exported — register it via `pluginRegistry`:

```typescript
import { pluginRegistry } from '@unchainedshop/core';
import { StripePlugin } from '@unchainedshop/plugins/payment/stripe';
import { HalfPriceManualPlugin } from '@unchainedshop/plugins/pricing/discount-half-price-manual';

pluginRegistry.register(StripePlugin);
pluginRegistry.register(HalfPriceManualPlugin);
```

Event emitters (`@unchainedshop/plugins/events/*`) are not `IPlugin`s: register them with `setEmitAdapter()` from `@unchainedshop/events` (the base preset sets the in-memory Node emitter).

Custom adapters are authored with the typed `registerX()` factories re-exported from `@unchainedshop/core` (e.g. `registerPaymentProvider`, `registerProductPricing`, `registerWorker`) — see `packages/core/src/factory/`.

### Core Module Pattern
Each core-* module follows a consistent pattern:
- **Database collections and schemas**: MongoDB collections with typed interfaces
- **Business logic**: Module-specific operations and queries
- **Configuration options**: Customizable settings passed during module initialization
- **TypeScript compilation**: Each package builds independently with project references

Example modules: core-orders, core-products, core-users, core-payment, core-delivery, core-assortments, core-filters, core-quotations, core-bookmarks, core-enrollments, core-warehousing, core-worker, core-files, core-events, core-countries, core-currencies, core-languages

### Architectural Constraints
**IMPORTANT**: Respect layer boundaries when working with packages:
- **DO NOT import `@unchainedshop/mongodb` outside of core-* and infrastructure packages** (exception: a plugin `module` factory receives a `mongodb.Db` and may use `@unchainedshop/mongodb` for the plugin's own collections, as gridfs, apple-iap, cryptopay, saferpay and ticketing do)
- The API layer (`@unchainedshop/api`) should only use types from core packages, never direct MongoDB imports
- Database queries and MongoDB-specific logic belong exclusively in core-* modules
- Higher-level packages (api, platform) should use the module APIs exposed by core packages

### Layer Responsibilities
- **Modules** (`core-*`) implement the reads and writes of their own collections and the business logic that stays within the module. They never get the context.
- **Services** (`packages/core/src/services` and custom services) hold business logic that spans several modules, or that combines module calls into a business process. They don't depend on the API layer, so GraphQL, MCP, workers and plugins share them.
- **Loaders** (`packages/api/src/loaders`) batch the reads of one request to avoid N+1 queries.
- **Resolvers** parse the parameters and the context of their root object, call services or module functions, and map the outcome to GraphQL errors. Business logic belongs in a module or a service, not in a resolver.
- **Locks** belong to the business process. Only the service that needs one takes it inline (`await using lock = await this.orders.acquireLock(id, kind)`) and reads its data again under the lock. Never wrap a resolver or a permission check in a lock.

### Permission Checks
- Resolvers never check permissions in their body and never call `context.roles.userHasPermission`: wrap them with `acl.checkResolver(action)`, fields with `acl.checkTypeResolver(action, …)`
- The decision lives in the `.allow` rules of the roles that grant the action. A rule gets `[root, params]` and decides from them, like `role.allow(actions.viewOrder, isOwnedOrder)` in `packages/api/src/roles/loggedIn.ts`
- Allow rules only add up, so a restriction is the rule a role grants the action with, instead of `() => true`
- Lists query only what the viewer may see instead of loading rows and checking each one
- A denied field raises `NoPermissionError` and never returns `null`

### TypeScript Configuration
- Uses TypeScript project references for incremental builds
- **MUST** use `"module": "NodeNext"` and `"moduleResolution": "NodeNext"` (native ESM)
- **MUST** enable `"allowImportingTsExtensions": true` for .ts imports
- Packages build to `lib/` with declaration files
- Individual packages extend shared base configs

### API Structure
The HTTP endpoints besides GraphQL (MCP, chat, plugin routes, back-channel logout, Admin UI) are WHATWG handlers defined once in `packages/api/src/http/createEndpoints.ts`. The Express and Fastify adapters mount them as native routes, the fetch handler and the Node adapter dispatch them. Keep endpoint logic in the handlers, not in an adapter:
- **Fetch handler**: Import `createFetchHandler` from `@unchainedshop/api/fetch` (Bun, Deno)
- **Node.js**: Import from `@unchainedshop/api/node`
- **Express**: Import from `@unchainedshop/api/express`
- **Fastify**: Import from `@unchainedshop/api/fastify`
- **GraphQL Yoga**: Core GraphQL server implementation
- **MCP Server**: Model Context Protocol server for AI integrations

### Development Workflow
1. Most development happens in `packages/` directory
2. Examples in `examples/` demonstrate different use cases (kitchensink, minimal, oidc, ticketing)
3. Integration tests in `tests/` directory validate end-to-end functionality
4. Unit tests live within each package alongside source files
5. The `npm run dev` command runs admin-ui, kitchensink example, and watches all packages

### Environment Configuration
- Use `.env` files for local configuration
- Default values in `.env.defaults`
- Integration tests load `.env.tests`, then optional `.env` overrides; already-set environment variables take precedence
- Node.js 26.12.1+ required (see .nvmrc)
- MongoDB required (or use MongoDB Memory Server for testing)
