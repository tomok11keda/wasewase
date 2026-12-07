/**
 * Timetable tab calendar section + Django calendar API wiring.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('calendar API module uses Django endpoints with mock gate', () => {
  assert.ok(existsSync(join(root, 'src/api/calendar.ts')));
  assert.ok(existsSync(join(root, 'src/mocks/calendar.ts')));
  const api = read('src/api/calendar.ts');
  assert.match(api, /\/api\/v1\/calendar\/events\//);
  assert.match(api, /\/api\/v1\/calendar\/events\/create\//);
  assert.match(api, /\/api\/v1\/calendar\/events\/\$\{id\}\//);
  assert.match(api, /\/api\/v1\/calendar\/events\/\$\{id\}\/delete\//);
  assert.match(api, /useNativeAuthMock \|\| !apiConfig\.allowLiveNetwork/);
  assert.match(api, /fetchCalendarMonth/);
  assert.match(api, /createCalendarEvent/);
  assert.match(api, /updateCalendarEvent/);
  assert.match(api, /deleteCalendarEvent/);
});

test('queryKeys include calendarMonth', () => {
  const keys = read('src/api/queryKeys.ts');
  assert.match(keys, /calendarMonth:/);
});

test('timetable tab switches between timetable and calendar', () => {
  const screen = read('app/(tabs)/timetable.tsx');
  assert.match(screen, /時間割/);
  assert.match(screen, /カレンダー/);
  assert.match(screen, /TimetableCalendarPanel/);
  assert.match(screen, /section === 'calendar'/);
  assert.match(screen, /fetchTimetableSlots/);
  assert.match(screen, /saveTimetableSlot/);
});

test('calendar panel covers loading empty error and CRUD', () => {
  const panel = read('components/TimetableCalendarPanel.tsx');
  assert.match(panel, /fetchCalendarMonth/);
  assert.match(panel, /createCalendarEvent/);
  assert.match(panel, /updateCalendarEvent/);
  assert.match(panel, /deleteCalendarEvent/);
  assert.match(panel, /読み込めませんでした|再試行/);
  assert.match(panel, /この日の予定はありません/);
  assert.match(panel, /予定を追加/);
  assert.match(panel, /ActivityIndicator/);
});

console.log('calendar tab verify OK');
