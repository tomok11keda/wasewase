/**
 * Phase 4 WS-C — Class enrollment & talk structural checks.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('courses API covers enroll / talk / reviews with mock gate', () => {
  const courses = read('src/api/courses.ts');
  assert.match(courses, /useNativeAuthMock \|\| !apiConfig\.allowLiveNetwork/);
  assert.match(courses, /\/api\/v1\/courses\/offerings\/\$\{.*\}\/enroll\//);
  assert.match(courses, /\/api\/v1\/courses\/offerings\/\$\{.*\}\/unenroll\//);
  assert.match(courses, /\/api\/v1\/courses\/offerings\/\$\{.*\}\/talk\//);
  assert.match(courses, /talk\/leave\//);
  assert.match(courses, /\/api\/v1\/courses\/talk\/\$\{.*\}\/messages\//);
  assert.match(courses, /messages\/send\//);
  assert.match(courses, /\/api\/v1\/courses\/offerings\/\$\{.*\}\/reviews\//);
  for (const name of [
    'enrollCourseOffering',
    'unenrollCourseOffering',
    'openCourseTalk',
    'leaveCourseTalk',
    'fetchCourseTalkMessages',
    'sendCourseTalkMessage',
    'postCourseReview',
  ]) {
    assert.match(courses, new RegExp(`export async function ${name}`));
  }

  const mock = read('src/mocks/studentLife.ts');
  for (const name of [
    'mockEnrollCourseOffering',
    'mockUnenrollCourseOffering',
    'mockOpenCourseTalk',
    'mockLeaveCourseTalk',
    'mockCourseTalkMessages',
    'mockSendCourseTalkMessage',
    'mockPostCourseReview',
  ]) {
    assert.match(mock, new RegExp(`export async function ${name}`));
  }
  assert.doesNotMatch(mock, /OfficialClass/);
  assert.doesNotMatch(courses, /OfficialClass/);
});

test('queryKeys include courseTalk', () => {
  const keys = read('src/api/queryKeys.ts');
  assert.match(keys, /courseTalk:\s*\(roomId/);
  assert.match(keys, /courseOffering:/);
  assert.match(keys, /courseReviews:/);
  assert.match(keys, /timetableSlots:/);
});

test('course detail wires enroll / talk / review UI', () => {
  const detail = read('app/courses/[id].tsx');
  assert.match(detail, /enrollCourseOffering/);
  assert.match(detail, /unenrollCourseOffering/);
  assert.match(detail, /openCourseTalk/);
  assert.match(detail, /postCourseReview/);
  assert.match(detail, /履修する|履修を解除/);
  assert.match(detail, /授業トーク/);
  assert.match(detail, /口コミを書く|口コミを投稿/);
  assert.match(detail, /overall_rating/);
  assert.match(detail, /difficulty_rating/);
  assert.match(detail, /timetableSlots/);
  assert.match(detail, /\/courses\/talk\/\$\{/);
});

test('course talk chat screen mirrors DM patterns', () => {
  assert.ok(existsSync(join(root, 'app/courses/talk/[roomId].tsx')));
  const talk = read('app/courses/talk/[roomId].tsx');
  assert.match(talk, /FlatList|FlashList/);
  assert.match(talk, /inverted/);
  assert.match(talk, /KeyboardAvoidingView/);
  assert.match(talk, /sendCourseTalkMessage/);
  assert.match(talk, /fetchCourseTalkMessages/);
  assert.match(talk, /_tempKey|temp-/);
  assert.match(talk, /before/);
  assert.match(talk, /再試行/);
});

test('stack registers course talk route', () => {
  const layout = read('app/_layout.tsx');
  assert.match(layout, /courses\/talk\/\[roomId\]/);
});

test('timetable shows enrolled sync note and refresh', () => {
  const timetable = read('app/(tabs)/timetable.tsx');
  assert.match(timetable, /履修登録|履修枠を更新|時間割に反映/);
  assert.match(timetable, /slotsQuery\.refetch|refetch\(\)/);
  assert.match(timetable, /fetchTimetableSlots/);
});

console.log('courses verify OK');
