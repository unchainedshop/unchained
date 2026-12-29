import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'tsup';

const source = (path) => fileURLToPath(new URL(path, import.meta.url));

// Other projects build on these names, so removing or renaming one is a breaking change.
const SHARED_BLOCKS = {
  ui: [
    'BulkActionsToolbar',
    'EntityMeta',
    'SelectionCheckbox',
    'TableActionsMenu',
  ],
  hooks: ['useListQuery', 'useRunAction'],
  modal: ['ModalTitle', 'useConfirmAction'],
};

test('the SDK entries export the shared building blocks', async (t) => {
  const outDir = mkdtempSync(join(tmpdir(), 'admin-ui-entries-'));
  t.after(() => rmSync(outDir, { recursive: true, force: true }));

  await build({
    entry: {
      ui: source('../components/ui/index.ts'),
      hooks: source('./hooks.ts'),
      modal: source('./modal.ts'),
    },
    format: ['esm'],
    platform: 'browser',
    outDir,
    config: false,
    tsconfig: source('../../tsconfig.json'),
    // only the modules of the admin-ui matter here, packages stay imports
    external: [/^(?!@\/)[^./]/],
    silent: true,
    metafile: true,
  });

  const { outputs } = JSON.parse(
    readFileSync(join(outDir, 'metafile-esm.json'), 'utf-8'),
  );
  const exportsOf = (entry) =>
    Object.entries(outputs).find(([file]) =>
      new RegExp(`/${entry}\\.m?js$`).test(file),
    )[1].exports;

  for (const [entry, names] of Object.entries(SHARED_BLOCKS)) {
    const missing = names.filter((name) => !exportsOf(entry).includes(name));
    assert.deepEqual(
      missing,
      [],
      `missing in @unchainedshop/admin-ui/${entry}`,
    );
  }
});
