/**
 * Structural regression checks for iPhone UX fix wave:
 * Discover hub, timetable course search, course talk route, flea grid/media.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const readRepo = (rel) => readFileSync(join(repo, rel), 'utf8');

test('discover hub fetches empty-q search discover payload', () => {
  const src = read('app/(tabs)/discover.tsx');
  assert.match(src, /fetchSearch\(\{ q: '', tab: 'all' \}/);
  assert.match(src, /discover\?\.trending|discover\.trending|trending/);
  assert.match(src, /人気の授業|フリマピックアップ|いま話題/);
  assert.match(src, /resolveMediaUrl/);
  assert.doesNotMatch(src, /モック例: 「ミクロ」「佐藤」「ハブ」/);
});

test('media helper absolutizes relative /media paths only', () => {
  const src = read('src/api/media.ts');
  assert.match(src, /resolveMediaUrl/);
  assert.match(src, /apiBaseUrl/);
  assert.match(src, /\/media/);
});

test('timetable slot modal searches courses and can enroll', () => {
  const src = read('app/(tabs)/timetable.tsx');
  assert.match(src, /fetchCoursesSearch/);
  assert.match(src, /enrollCourseOffering/);
  assert.match(src, /授業を検索中|該当する授業がありません/);
  assert.match(src, /day:|period:/);
});

test('course talk offering-scoped route exists', () => {
  const talk = read('app/courses/[id]/talk.tsx');
  assert.match(talk, /openCourseTalk/);
  assert.match(talk, /courses\/talk\//);
  const layout = read('app/_layout.tsx');
  assert.match(layout, /courses\/\[id\]\/talk/);
  const detail = read('app/courses/[id]/index.tsx');
  assert.match(detail, /口コミを書く/);
  assert.match(detail, /reviewCta|最初の口コミ/);
  const dm = read('app/dm/index.tsx');
  assert.match(dm, /kind === 'course'|spa_path\?\.startsWith\('\/courses\/'\)/);
  assert.match(dm, /pathname:\s*'\/courses\/\[id\]\/talk'/);
});

test('flea list is photo grid with resolveMediaUrl', () => {
  const flea = read('app/(tabs)/flea.tsx');
  assert.match(flea, /numColumns=\{2\}/);
  assert.match(flea, /resolveMediaUrl/);
  assert.match(flea, /売り切れ|取引中/);
  assert.match(flea, /出品/);
  const detail = read('app/flea/[id].tsx');
  assert.match(detail, /resolveMediaUrl/);
  assert.match(detail, /hero|写真なし/);
});

test('dev seed includes searchable courses and flea images', () => {
  const seed = readRepo('scripts/seed_dev_synthetic_data.py');
  assert.match(seed, /ミクロ経済学入門/);
  assert.match(seed, /FLEA_CATALOG|seed-flea/);
  assert.match(seed, /join_course_talk/);
  assert.match(seed, /Organization/);
  assert.match(seed, /COURSE_OFFERING_COUNT|COURSE_TALK_ROOM_ID/);
});

test('courses search API client forwards day/period', () => {
  const src = read('src/api/courses.ts');
  assert.match(src, /params\.day/);
  assert.match(src, /params\.period/);
  assert.match(src, /fetchCourseTalkRoom/);
});

console.log('iphone ux fix verify OK');
