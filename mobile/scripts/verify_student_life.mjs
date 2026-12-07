/**
 * Student-life (search / flea / timetable / courses) structural checks.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('student-life API modules exist with mock gate', () => {
  for (const file of [
    'src/api/search.ts',
    'src/api/flea.ts',
    'src/api/timetable.ts',
    'src/api/courses.ts',
    'src/mocks/studentLife.ts',
  ]) {
    assert.ok(existsSync(join(root, file)), file);
    const src = read(file);
    assert.match(
      src,
      /useNativeAuthMock \|\| !apiConfig\.allowLiveNetwork|mockSearch|MOCK_/
    );
  }
  const search = read('src/api/search.ts');
  assert.match(search, /\/api\/v1\/search\//);
  const flea = read('src/api/flea.ts');
  assert.match(flea, /\/api\/v1\/flea\//);
  assert.match(flea, /\/api\/v1\/flea\/products\//);
  const timetable = read('src/api/timetable.ts');
  assert.match(timetable, /\/api\/timetable\/slots\//);
  assert.match(timetable, /\/api\/timetable\/slot\//);
  assert.match(timetable, /\/api\/timetable\/visibility\//);
  assert.match(timetable, /\/api\/timetable\/user\/\$\{/);
  assert.match(timetable, /fetchUserTimetableSlots/);
  const courses = read('src/api/courses.ts');
  assert.match(courses, /\/api\/v1\/courses\/discover\//);
  assert.match(courses, /\/api\/v1\/courses\/search\//);
  assert.match(courses, /\/api\/v1\/courses\/offerings\//);
});

test('queryKeys scoped for student-life', () => {
  const keys = read('src/api/queryKeys.ts');
  for (const name of [
    'search',
    'fleaList',
    'fleaProduct',
    'timetableSlots',
    'timetableUserSlots',
    'coursesDiscover',
    'coursesSearch',
    'courseOffering',
    'courseReviews',
  ]) {
    assert.match(keys, new RegExp(`${name}:`));
  }
  assert.match(keys, /userId/);
});

test('discover / timetable / courses screens wired', () => {
  const discover = read('app/(tabs)/discover.tsx');
  assert.match(discover, /fetchSearch/);
  assert.match(discover, /FlashList/);
  assert.match(discover, /TextInput/);
  assert.match(discover, /\/users\/\$\{/);
  assert.match(discover, /\/posts\/\$\{/);
  assert.match(discover, /\/flea\/\$\{/);
  assert.match(discover, /\/courses\/\$\{/);
  assert.doesNotMatch(discover, /クーポンタブ/);

  const timetable = read('app/(tabs)/timetable.tsx');
  assert.match(timetable, /fetchTimetableSlots/);
  assert.match(timetable, /saveTimetableSlot/);
  assert.match(timetable, /Modal|TextInput/);
  assert.match(timetable, /カレンダー/);
  assert.match(timetable, /TimetableCalendarPanel/);

  const courses = read('app/(tabs)/courses.tsx');
  assert.match(courses, /fetchCoursesDiscover/);
  assert.match(courses, /fetchCoursesSearch/);
  assert.match(courses, /\/courses\/\$\{/);

  assert.ok(existsSync(join(root, 'app/(tabs)/flea.tsx')));
  const fleaTab = read('app/(tabs)/flea.tsx');
  assert.match(fleaTab, /fetchFleaList/);
  assert.match(fleaTab, /\/flea\/exhibit/);
  assert.match(fleaTab, /\/flea\/trades/);
  assert.match(fleaTab, /\/flea\/\$\{/);

  assert.ok(existsSync(join(root, 'app/flea/[id].tsx')));
  assert.ok(existsSync(join(root, 'app/courses/[id]/index.tsx')));
  const flea = read('app/flea/[id].tsx');
  assert.match(flea, /fetchFleaProduct/);
  const courseDetail = read('app/courses/[id]/index.tsx');
  assert.match(courseDetail, /fetchCourseOfferingDetail/);
  assert.match(courseDetail, /fetchCourseReviews/);
  assert.match(courseDetail, /FlashList/);
});

test('stack layout registers flea and courses detail', () => {
  const layout = read('app/_layout.tsx');
  assert.match(layout, /flea\/\[id\]/);
  assert.match(layout, /courses\/\[id\]\/index/);
});

test('coupons are not a student tab (production parity)', () => {
  assert.equal(existsSync(join(root, 'app/(tabs)/coupons.tsx')), false);
  const theme = read('constants/theme.ts');
  assert.match(theme, /couponsEnabled:\s*false/);
  const tabs = read('app/(tabs)/_layout.tsx');
  assert.doesNotMatch(tabs, /name="coupons"/);
  assert.match(tabs, /name="flea"/);
});

test('mock Japanese dummy data present', () => {
  const mock = read('src/mocks/studentLife.ts');
  assert.match(mock, /ミクロ経済学/);
  assert.match(mock, /早稲田/);
  assert.match(mock, /mockSearch/);
  assert.match(mock, /mockTimetableSlots/);
  assert.match(mock, /mockFetchUserTimetableSlots/);
  assert.match(mock, /mockCoursesDiscover/);
  assert.match(mock, /mockDeleteCourseTalkMessage/);
});

console.log('student-life verify OK');
