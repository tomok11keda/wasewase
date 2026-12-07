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
  assert.match(courses, /messages\/\$\{.*\}\/delete\//);
  for (const name of [
    'enrollCourseOffering',
    'unenrollCourseOffering',
    'openCourseTalk',
    'fetchCourseTalkRoom',
    'leaveCourseTalk',
    'fetchCourseTalkMessages',
    'sendCourseTalkMessage',
    'deleteCourseTalkMessage',
    'postCourseReview',
  ]) {
    assert.match(courses, new RegExp(`export async function ${name}`));
  }
  assert.match(courses, /params\.day/);
  assert.match(courses, /params\.period/);

  const mock = read('src/mocks/studentLife.ts');
  for (const name of [
    'mockEnrollCourseOffering',
    'mockUnenrollCourseOffering',
    'mockOpenCourseTalk',
    'mockLeaveCourseTalk',
    'mockCourseTalkMessages',
    'mockSendCourseTalkMessage',
    'mockDeleteCourseTalkMessage',
    'mockPostCourseReview',
  ]) {
    assert.match(mock, new RegExp(`export async function ${name}`));
  }
  assert.doesNotMatch(mock, /OfficialClass/);
  assert.doesNotMatch(courses, /OfficialClass/);
});

test('queryKeys include courseTalk and timetableUserSlots', () => {
  const keys = read('src/api/queryKeys.ts');
  assert.match(keys, /courseTalk:\s*\(roomId/);
  assert.match(keys, /courseOffering:/);
  assert.match(keys, /courseReviews:/);
  assert.match(keys, /timetableSlots:/);
  assert.match(keys, /timetableUserSlots:/);
});

test('course detail wires enroll / talk / review UI', () => {
  const detail = read('app/courses/[id]/index.tsx');
  assert.match(detail, /enrollCourseOffering/);
  assert.match(detail, /unenrollCourseOffering/);
  assert.match(detail, /postCourseReview/);
  assert.match(detail, /履修する|履修を解除/);
  assert.match(detail, /授業トーク/);
  assert.match(detail, /口コミを書く|口コミを投稿/);
  assert.match(detail, /overall_rating/);
  assert.match(detail, /difficulty_rating/);
  assert.match(detail, /timetableSlots/);
  // Cap parity: detail navigates to offering-scoped /courses/[id]/talk entry.
  assert.match(detail, /pathname:\s*'\/courses\/\[id\]\/talk'/);
  const talkEntry = read('app/courses/[id]/talk.tsx');
  assert.match(talkEntry, /openCourseTalk/);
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

test('course talk supports own-message delete with confirm', () => {
  const talk = read('app/courses/talk/[roomId].tsx');
  assert.match(talk, /deleteCourseTalkMessage/);
  assert.match(talk, /Alert\.alert/);
  assert.match(talk, /このメッセージを削除しますか/);
  assert.match(talk, /is_mine/);
  assert.match(talk, /is_deleted/);
  assert.match(talk, /このメッセージは削除されました/);
  assert.match(talk, /onLongPress/);
  const mock = read('src/mocks/studentLife.ts');
  assert.match(mock, /mockDeleteCourseTalkMessage/);
  assert.match(mock, /is_mine/);
  assert.match(mock, /status:\s*403/);
});

test('other-user timetable API and screens', () => {
  const timetableApi = read('src/api/timetable.ts');
  assert.match(timetableApi, /fetchUserTimetableSlots/);
  assert.match(timetableApi, /\/api\/timetable\/user\/\$\{/);
  const mock = read('src/mocks/studentLife.ts');
  assert.match(mock, /mockFetchUserTimetableSlots/);
  assert.match(mock, /read_only/);
  assert.ok(existsSync(join(root, 'components/TimetableReadOnlyGrid.tsx')));
  assert.ok(existsSync(join(root, 'app/timetable/user/[userPk].tsx')));
  const other = read('app/timetable/user/[userPk].tsx');
  assert.match(other, /fetchUserTimetableSlots/);
  assert.match(other, /閲覧のみ|非公開/);
  assert.match(other, /TimetableReadOnlyGrid/);
  const profile = read('app/users/[id].tsx');
  assert.match(profile, /can_view_timetable/);
  assert.match(profile, /fetchUserTimetableSlots/);
  assert.match(profile, /このユーザーの時間割は非公開です/);
  assert.match(profile, /timetable\/user/);
  const contracts = read('src/api/contracts.ts');
  assert.match(contracts, /can_view_timetable/);
  assert.match(contracts, /is_timetable_public/);
});

test('stack registers course talk and other-user timetable routes', () => {
  const layout = read('app/_layout.tsx');
  assert.match(layout, /courses\/talk\/\[roomId\]/);
  assert.match(layout, /timetable\/user\/\[userPk\]/);
});

test('timetable shows enrolled sync note and refresh', () => {
  const timetable = read('app/(tabs)/timetable.tsx');
  assert.match(timetable, /履修登録|履修枠を更新|時間割に反映/);
  assert.match(timetable, /slotsQuery\.refetch|refetch\(\)/);
  assert.match(timetable, /fetchTimetableSlots/);
  assert.match(timetable, /自分の時間割/);
});

console.log('courses verify OK');
