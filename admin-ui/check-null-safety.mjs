// Checks chosen folders with `strictNullChecks`, which is still off for the rest of the Admin UI.
// TypeScript also checks every file that a folder imports, and an option cannot differ between
// files. So this checks the whole Admin UI and only fails for errors inside the chosen folders.
//
// To add a folder, list it below, run `npm run check:null-safety` and fix what it reports.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const NULL_SAFE_FOLDERS = ['src/modules/product-review'];

const missingFolders = NULL_SAFE_FOLDERS.filter(
  (folder) => !existsSync(new URL(folder, import.meta.url)),
);
if (missingFolders.length) {
  console.error(`Folders not found: ${missingFolders.join(', ')}`);
  process.exit(1);
}

const { stdout, stderr, status } = spawnSync(
  'npx tsc --noEmit --strictNullChecks --incremental false --pretty false',
  { cwd: import.meta.dirname, encoding: 'utf8', shell: true },
);

// an error starts with its file, the lines that explain it are indented
const errors = stdout.split(/\r?\n(?=\S)/).filter((error) => error.trim());
const isInOtherFolder = (error) =>
  /^\S+\.[cm]?[jt]sx?\(\d+,\d+\): error TS/.test(error) &&
  !NULL_SAFE_FOLDERS.some((folder) => error.startsWith(`${folder}/`));

const relevantErrors = errors.filter((error) => !isInOtherFolder(error));
if (relevantErrors.length || (status !== 0 && !errors.length)) {
  console.error([...relevantErrors, stderr].join('\n').trim());
  process.exit(1);
}
console.log(
  `No null errors in ${NULL_SAFE_FOLDERS.join(', ')} (${errors.length} left elsewhere)`,
);
