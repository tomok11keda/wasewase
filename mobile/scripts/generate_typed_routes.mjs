/**
 * Generate `.expo/types/router.d.ts` so `tsc` sees the same Expo Router
 * typed routes that `expo start` creates on a developer Mac.
 *
 * Without this file, `Href` falls back to `string | HrefObject` and Mac-only
 * typed-route errors slip past CI.
 */
import { mkdirSync, existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appRoot = join(root, 'app');
const outDir = join(root, '.expo', 'types');
const require = createRequire(import.meta.url);

process.env.EXPO_ROUTER_APP_ROOT = appRoot;

const typedRoutesPath = join(
  root,
  'node_modules/expo/node_modules/@expo/cli/node_modules/@expo/router-server/build/typed-routes/index.js'
);

if (!existsSync(typedRoutesPath)) {
  console.error(
    `generate_typed_routes: missing ${typedRoutesPath} (install mobile deps first)`
  );
  process.exit(1);
}

const { regenerateDeclarations } = require(typedRoutesPath);
mkdirSync(outDir, { recursive: true });
regenerateDeclarations(outDir, {});

// regenerateDeclarations is debounced (~1s); wait then verify.
await new Promise((r) => setTimeout(r, 1200));

const routerDts = join(outDir, 'router.d.ts');
if (!existsSync(routerDts)) {
  console.error('generate_typed_routes: router.d.ts was not written');
  process.exit(1);
}
const body = readFileSync(routerDts, 'utf8');
if (!body.includes("declare module 'expo-router'")) {
  console.error('generate_typed_routes: router.d.ts looks invalid');
  process.exit(1);
}

console.log(`generate_typed_routes: wrote ${routerDts}`);
