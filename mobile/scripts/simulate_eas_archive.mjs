/**
 * Offline stand-in for `eas build:inspect --stage archive`.
 * Applies repo-root .easignore the same way EAS does when it replaces .gitignore.
 * Never prints file contents — only relative paths, bytes, sha256_12.
 *
 * Exit 0 when Firebase configs that exist on disk would be archived and
 * common secret patterns would not.
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
  mkdirSync,
  rmSync,
} from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ignore = require(join(dirname(fileURLToPath(import.meta.url)), '..', 'node_modules/ignore'));

const mobileRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(mobileRoot, '..');
const easignorePath = join(repoRoot, '.easignore');
const outDir = process.env.EAS_ARCHIVE_OUT || join(mobileRoot, '.tmp-eas-archive-inspect');

const MUST_INCLUDE = [
  'mobile/config/firebase/GoogleService-Info.plist',
  'mobile/config/firebase/google-services.json',
];
const MUST_EXCLUDE_IF_PRESENT = [
  'mobile/AuthKey_FAKE.p8',
  'mobile/leak.pem',
  'mobile/.env.local',
  'AuthKey.p8',
  'secrets/AuthKey.p8',
];

function patternsFromEasignore() {
  if (!existsSync(easignorePath)) {
    console.error('FAIL: missing repo-root .easignore');
    process.exit(1);
  }
  return readFileSync(easignorePath, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}

function walkFiles(absDir, acc = []) {
  if (!existsSync(absDir)) return acc;
  for (const name of readdirSync(absDir)) {
    if (name === 'node_modules' || name === '.git' || name === '.worktrees') continue;
    const abs = join(absDir, name);
    let st;
    try {
      st = statSync(abs);
    } catch {
      continue;
    }
    if (st.isDirectory()) walkFiles(abs, acc);
    else if (st.isFile()) acc.push(abs);
  }
  return acc;
}

function fingerprint(abs) {
  const buf = readFileSync(abs);
  return {
    bytes: buf.length,
    sha256_12: createHash('sha256').update(buf).digest('hex').slice(0, 12),
  };
}

function toPosix(p) {
  return p.split(sep).join('/');
}

const ig = ignore().add(patternsFromEasignore());
const all = walkFiles(repoRoot);
const included = [];
for (const abs of all) {
  const rel = toPosix(relative(repoRoot, abs));
  if (!rel || rel.startsWith('..')) continue;
  if (ig.ignores(rel)) continue;
  included.push(rel);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
writeFileSync(
  join(outDir, 'INCLUDED_PATHS.txt'),
  included.sort().join('\n') + '\n',
  'utf8'
);

console.log('OK  simulated EAS archive via repo-root .easignore');
console.log(`    included_paths=${included.length} out=${outDir}`);

let status = 0;
for (const rel of MUST_INCLUDE) {
  const abs = join(repoRoot, rel);
  const wouldInclude = !ig.ignores(rel);
  if (!existsSync(abs)) {
    if (rel.endsWith('google-services.json')) {
      console.log(`WARN missing on disk (skip require): ${rel}`);
      continue;
    }
    console.error(`FAIL missing on disk (required for iOS): ${rel}`);
    status = 1;
    continue;
  }
  if (!wouldInclude) {
    console.error(`FAIL .easignore would DROP ${rel}`);
    status = 1;
    continue;
  }
  const meta = fingerprint(abs);
  // Copy into out dir for Mac parity with inspect layout (metadata only logged).
  const dest = join(outDir, rel);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, readFileSync(abs));
  console.log(
    `OK  archive would include ${rel} bytes=${meta.bytes} sha256_12=${meta.sha256_12}`
  );
}

for (const rel of MUST_EXCLUDE_IF_PRESENT) {
  const abs = join(repoRoot, rel);
  if (!existsSync(abs)) continue;
  if (!ig.ignores(rel)) {
    console.error(`FAIL .easignore would INCLUDE secret path ${rel}`);
    status = 1;
  } else {
    console.log(`OK  archive would exclude secret path ${rel}`);
  }
}

// Pattern sweep over included list (.env.example templates are allowed)
const secretHit = included.filter((rel) => {
  if (/\.(p8|p12|pem|jks|mobileprovision)$/i.test(rel)) return true;
  const base = rel.split('/').pop() || rel;
  if (base === '.env.example') return false;
  return (
    base === '.env' ||
    base.endsWith('.env.local') ||
    /^\.env\..+\.local$/.test(base) ||
    base === '.env.local'
  );
});
if (secretHit.length) {
  console.error('FAIL simulated archive contains secret-like paths:');
  for (const rel of secretHit) console.error(`  - ${rel}`);
  status = 1;
} else {
  console.log('OK  no .p8/.pem/.p12/.jks/.env.local paths in simulated archive');
}

process.exit(status);
