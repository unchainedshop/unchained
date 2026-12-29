# Admin UI Plugins

Extend the Unchained admin-ui with your own pages, entity managers, tabs, and
dashboard widgets — without forking it. A plugin is a single ESM bundle plus a
manifest you register on the engine; the admin-ui discovers and loads it at
runtime.

## How it works

- Plugins are built with `definePluginConfig()` from
  `@unchainedshop/admin-ui/plugin-build` into one standard ESM bundle.
- Dependencies the host app already ships (React, Apollo, react-intl, the
  `@unchainedshop/admin-ui/*` SDK modules, ...) are left as bare import
  specifiers. In the browser, an import map resolves them to the host's own
  module instances, so your plugin runs on the exact same React/Apollo as the
  admin-ui. Everything else you import gets bundled in.
- The engine serves your bundle under `/admin-plugins/<name>.js` and a
  manifest under `/admin-ui-plugins.json`; the admin-ui loads bundles with a
  native dynamic `import()`.

The module graph (which specifiers are shared vs. bundled) is defined in
[`plugin-runtime.cjs`](./plugin-runtime.cjs), re-exported by `plugin-runtime.mjs` — see `SHARED_DEP_SHIMS` and
`SDK_ENTRY_KEYS`.

## Writing a plugin

Minimal project layout (see `examples/kitchensink/plugins/bookmark-manager`
for a complete one):

```
my-plugin/
├── package.json
├── tsup.config.ts
└── src/
    └── index.tsx
```

`package.json`:

```json
{
  "name": "my-plugin",
  "type": "module",
  "scripts": { "build": "tsup", "build:watch": "tsup --watch" },
  "devDependencies": {
    "@types/react": "^19.0.0",
    "@unchainedshop/admin-ui": "^5.0.0-alpha.16",
    "esbuild": "^0.25.0",
    "react": "^19.0.0",
    "tsup": "^9.0.0"
  }
}
```

`tsup.config.ts`:

```ts
import { definePluginConfig } from '@unchainedshop/admin-ui/plugin-build';

export default definePluginConfig('my-plugin');
```

`src/index.tsx` — export every component your manifest references, as named
exports:

```tsx
export { default as ThingList } from './components/ThingList';
export { default as ThingDetail } from './components/ThingDetail';
export { default as ThingWidget } from './components/ThingWidget';
```

Inside components you can import from the host SDK:

```tsx
import { Button } from '@unchainedshop/admin-ui/ui';
import { useForm } from '@unchainedshop/admin-ui/hooks';
import { useProducts } from '@unchainedshop/admin-ui/modules/product';
import { usePluginRuntime } from '@unchainedshop/admin-ui/plugins';
import { useQuery } from '@apollo/client/react';
import { FormattedMessage } from 'react-intl';
```

SDK components and hooks use the host app's contexts: `useModal` opens the
admin-ui modal, `useApp` returns the selected locale, the shop info and all currencies,
`useFormatPrice` formats an amount with the decimals of its currency, and
`useAuth().hasRole(action)` checks the actions of the user
(`User.allowedActions`), including the actions your plugin adds with
`rolesOptions.additionalActions`; administrators hold all of them. Build pages like the admin-ui does, with `BreadCrumbs`,
`PageHeader`, `Tab`, `FormWrapper` and `LocaleWrapper` from
`@unchainedshop/admin-ui/ui`; core forms such as `ProductTextsForm` and
`ProductMediaForm` (`@unchainedshop/admin-ui/modules/product`) can be embedded
as they are. `ProductTextsForm` takes `updateTexts` and `ProductMediaForm` takes
`addMedia`, `reorderMedia` and `removeMedia` to save through other mutations, called
like the core hooks they replace; `PUTMedia` and `useConfirmMediaUpload` finish an
upload your mutation prepared.

Form fields read their state from the `Form` provider, so wrap them in `Form`
from the same `form` entry and pass it the result of `useForm`:

```tsx
import { Form, TextField, SubmitButton } from '@unchainedshop/admin-ui/form';
import { useForm } from '@unchainedshop/admin-ui/hooks';

const ThingForm = ({ onSave }) => {
  const form = useForm({
    submit: async ({ title }) => ({ success: await onSave(title) }),
    initialValues: { title: '' },
  });
  return (
    <Form form={form}>
      <TextField name="title" label="Title" required />
      <SubmitButton label="Save" />
    </Form>
  );
};
```

### Lists, confirmations and toasts

The building blocks of the core pages are part of the SDK too:

| Export | Entry | Purpose |
| --- | --- | --- |
| `useListQuery` | `hooks` | Search, paging, sorting and tags of a list, stored in the URL |
| `useRunAction` | `hooks` | Runs a mutation and reports its outcome as a toast |
| `useConfirmAction` | `modal` | Asks for confirmation, then does the same as `useRunAction` |
| `ModalTitle` | `modal` | Title of your own modal content, it names the dialog for screen readers |
| `EntityMeta` | `ui` | Id, type and dates below the title of a detail page |
| `TableActionsMenu` | `ui` | Edit and delete menu of a table row |
| `SelectionCheckbox`, `BulkActionsToolbar` | `ui` | Row selection and the actions for the selected rows |

```tsx
import { TableActionsMenu } from '@unchainedshop/admin-ui/ui';
import { useConfirmAction } from '@unchainedshop/admin-ui/modal';

const ThingActions = ({ thing, removeThing }) => {
  const confirmAction = useConfirmAction();
  return (
    <TableActionsMenu
      onDelete={() =>
        confirmAction({
          headerText: 'Delete thing',
          message: `Delete ${thing.title}?`,
          okText: 'Delete',
          successMessage: 'Thing deleted',
          onConfirm: () => removeThing(thing._id),
        })
      }
    />
  );
};
```

## Registering a plugin on the engine

Pass the manifest in the `adminUI.plugins` option of the Express or Fastify
`connect()`:

```ts
adminUI: {
  plugins: [
    {
      name: 'my-plugin',            // [a-z0-9._-], used in URLs
      version: '1.0.0',             // optional, informational
      bundlePath: resolve(__dirname, '../plugins/my-plugin/dist/index.js'),
      navigation: {                 // optional: groups nav items in a submenu
        label: 'My Plugin',
        icon: 'bookmark',           // heroicon name
        requiredRole: 'viewProducts',
        sortOrder: 75,              // position among sidebar items, see below
      },
      slots: {
        entities: [
          {
            path: '/things',        // page lives at /ext/things
            label: 'Things',
            icon: 'bookmark',
            requiredRole: 'viewProducts',
            sortOrder: 75,
            components: {
              list: 'ThingList',    // must match a named export of the bundle
              detail: 'ThingDetail',
              create: 'ThingCreate' // optional
            },
          },
        ],
        pages: [
          { path: '/reports', label: 'Reports', component: 'ReportsPage' },
        ],
        'dashboard:widgets': [
          { component: 'ThingWidget', width: 'half' }, // full | half | third
        ],
        'product:tabs': [
          { label: 'Things', component: 'ProductThingsTab' },
        ],
      },
    },
  ],
}
```

Slot types: `entities` (list/detail/create pages under `/ext/<path>`),
`pages` (single custom page under `/ext/<path>`), `dashboard:widgets`, and
`<entity>:tabs` for `product`, `assortment`, `filter`, `user`, `order`.

- `requiredRole` — action name (such as `viewProducts`) checked against the logged-in user's `allowedActions`; the item is
  hidden without it.
- `sortOrder` — position in the sidebar. Built-in items use 0–130 in steps of
  10 (Orders 30, Products 40, Users 70, System settings 110, ...). Items
  without a `sortOrder` keep their relative order after ordered ones. Inside a
  navigation group, the `sortOrder` of the entities and pages orders the
  submenu.

Plugins with the same `navigation.label` share one submenu: the first plugin's
icon is used, the group takes the lowest `sortOrder`, and a group
`requiredRole` only applies if every plugin of the group sets the same one.
Each page still comes from the bundle of the plugin that declares it, so a
project can add its own pages to the submenu of a package plugin, for example
`navigation: ticketingNavigation` from `@unchainedshop/ticketing/admin-plugin`.

At startup the engine validates the manifest against the bundle and logs a
warning if a referenced component is not exported, if two plugins share a
name, or if the bundle was built against a different admin-ui SDK version
than the one running.

## Development workflow

### Client project with the packaged Admin UI

The engine can serve the prebuilt Admin UI from the installed
`@unchainedshop/admin-ui` npm package while you develop local extensions.
Register the local plugin's `dist/index.js` as its `bundlePath`, build the
plugin before starting the engine, and run its build watcher alongside the
engine. Open the engine's Admin UI URL and refresh after a successful rebuild.
Only the local extension needs rebuilding; the packaged Admin UI stays prebuilt.

Both Kitchensink examples provide this workflow through `npm run dev` in the
example directory: an initial plugin build followed by backend and plugin
watchers. `npm run dev:server` starts only the backend. The repository root's
`npm run dev` also starts Next.js for development of the Admin UI itself.

In a standalone project, use published package versions instead of the
examples' repository-local `file:` dependencies, and use the same
`@unchainedshop/admin-ui` version for the engine and plugin build. Install the
plugin's dependencies separately if it is not included in your npm workspaces.

### Rebuilds and refreshes

Run the plugin build in watch mode next to the engine:

```bash
cd my-plugin && npm run build:watch
```

In dev mode (`NODE_ENV !== 'production'`) the engine picks up bundle changes
on the next manifest request — reload the admin-ui to get the new bundle. In
production, bundles are read once at startup and served with immutable
caching, keyed by content hash.

The plugin bundle must exist when the engine starts. If it was missing at
startup, build it and restart the engine. This workflow uses browser refreshes;
it does not provide React Fast Refresh or preserve component state across edits.

## Content-Security-Policy

The engine injects the import map as an inline `<script type="importmap">`
tag. If you serve the admin-ui with a strict CSP, provide a nonce and it will
be added to the tag:

- **Express + helmet**: set `res.locals.cspNonce` in a middleware (as in
  helmet's CSP nonce docs) before the admin-ui router.
- **Fastify + @fastify/helmet**: register with `enableCSPNonces: true`; the
  engine reads `reply.cspNonce.script`.

Without a nonce, `script-src` must allow the inline import map tag.
