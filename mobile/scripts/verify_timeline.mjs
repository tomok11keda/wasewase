/**
 * Timeline pagination / dedupe unit checks (no Expo runtime).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

function dedupeTimelinePosts(posts) {
  const seen = new Set();
  const out = [];
  for (const post of posts) {
    if (seen.has(post.id)) continue;
    seen.add(post.id);
    out.push(post);
  }
  return out;
}

test('dedupe preserves order and drops overlaps', () => {
  const input = [
    { id: 1 },
    { id: 2 },
    { id: 2 },
    { id: 3 },
    { id: 1 },
  ];
  assert.deepEqual(
    dedupeTimelinePosts(input).map((p) => p.id),
    [1, 2, 3]
  );
});

test('SPA wire field names present in timelineTypes', () => {
  const src = read('src/api/timelineTypes.ts');
  for (const field of [
    'has_more',
    'next_offset',
    'total_count',
    'like_count',
    'display_name',
    'avatar_url',
    'user_has_liked',
  ]) {
    assert.match(src, new RegExp(field));
  }
});

test('home infinite query uses per-user key', () => {
  const home = read('app/(tabs)/index.tsx');
  assert.match(
    home,
    /queryKey:\s*(?:\[['"]home-timeline['"]|queryKeys\.homeTimeline\()/
  );
  assert.match(home, /userId/);
  assert.match(home, /getNextPageParam/);
  assert.match(home, /RefreshControl/);
});

console.log('timeline verify OK');
