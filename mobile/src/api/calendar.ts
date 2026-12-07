/**
 * Personal calendar API — `/api/v1/calendar/events/` (+ create/update/delete).
 * Mirrors SPA `frontend/src/features/calendar/api.ts` for RN timetable tab.
 */

import { apiRequest } from '@/src/api/client';
import { apiConfig } from '@/src/api/config';
import {
  mockCreateCalendarEvent,
  mockDeleteCalendarEvent,
  mockFetchCalendarMonth,
  mockUpdateCalendarEvent,
} from '@/src/mocks/calendar';

export type CalendarCategory =
  | 'class'
  | 'assignment'
  | 'exam'
  | 'seminar'
  | 'club'
  | 'other';

export type CalendarEvent = {
  id: number;
  title: string;
  date: string;
  start_time: string;
  end_time: string;
  memo: string;
  category: CalendarCategory | string;
  category_label: string;
  updated_at?: string;
};

export type CalendarDot = {
  count: number;
  titles: string[];
  extra: number;
};

export type CourseCalendarException = {
  id: number;
  offering_id: number;
  date: string;
  status: string;
  offering_title: string;
  instructor: string;
  created_at?: string;
  updated_at?: string;
};

export type CalendarMonthPayload = {
  ok: boolean;
  year: number;
  month: number;
  events: CalendarEvent[];
  by_date: Record<string, CalendarEvent[]>;
  dots: Record<string, CalendarDot>;
  course_exceptions?: CourseCalendarException[];
  categories: Array<{ value: string; label: string }>;
};

export type CalendarEventInput = {
  title: string;
  date: string;
  start_time?: string;
  end_time?: string;
  memo?: string;
  category?: string;
};

export const DEFAULT_CALENDAR_CATEGORIES = [
  { value: 'class', label: '授業' },
  { value: 'assignment', label: '課題' },
  { value: 'exam', label: 'テスト' },
  { value: 'seminar', label: 'ゼミ' },
  { value: 'club', label: 'サークル' },
  { value: 'other', label: 'その他' },
] as const;

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

function normalizeMonth(data: CalendarMonthPayload): CalendarMonthPayload {
  return {
    ...data,
    events: Array.isArray(data.events) ? data.events : [],
    by_date: data.by_date || {},
    dots: data.dots || {},
    course_exceptions: Array.isArray(data.course_exceptions)
      ? data.course_exceptions
      : [],
    categories: Array.isArray(data.categories) && data.categories.length
      ? data.categories
      : [...DEFAULT_CALENDAR_CATEGORIES],
  };
}

export async function fetchCalendarMonth(
  year: number,
  month: number,
  options?: { signal?: AbortSignal }
): Promise<CalendarMonthPayload> {
  if (useMock()) {
    return mockFetchCalendarMonth(year, month);
  }
  const qs = new URLSearchParams({
    year: String(year),
    month: String(month),
  });
  const data = await apiRequest<CalendarMonthPayload>({
    method: 'GET',
    path: `/api/v1/calendar/events/?${qs.toString()}`,
    signal: options?.signal,
  });
  return normalizeMonth(data);
}

export async function createCalendarEvent(
  input: CalendarEventInput
): Promise<CalendarEvent> {
  if (useMock()) {
    return mockCreateCalendarEvent(input);
  }
  const data = await apiRequest<{ ok: boolean; event: CalendarEvent }>({
    method: 'POST',
    path: '/api/v1/calendar/events/create/',
    body: input,
  });
  return data.event;
}

export async function updateCalendarEvent(
  id: number,
  input: CalendarEventInput
): Promise<CalendarEvent> {
  if (useMock()) {
    return mockUpdateCalendarEvent(id, input);
  }
  const data = await apiRequest<{ ok: boolean; event: CalendarEvent }>({
    method: 'POST',
    path: `/api/v1/calendar/events/${id}/`,
    body: input,
  });
  return data.event;
}

export async function deleteCalendarEvent(id: number): Promise<void> {
  if (useMock()) {
    await mockDeleteCalendarEvent(id);
    return;
  }
  await apiRequest<{ ok: boolean }>({
    method: 'POST',
    path: `/api/v1/calendar/events/${id}/delete/`,
    body: {},
  });
}

/** JS Date.getDay(): Sun=0 … Sat=6 → timetable Mon=0 … Sat=5, or null for Sun. */
export function jsWeekdayToTimetableDayIndex(jsDay: number): number | null {
  if (jsDay === 0) return null;
  return jsDay - 1;
}

export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatMonthTitle(year: number, month: number): string {
  return `${year}年${month}月`;
}

const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const;

export function formatDayHeading(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const w = WEEKDAY_LABELS[d.getDay()] || '';
  return `${d.getMonth() + 1}月${d.getDate()}日（${w}）`;
}

export function buildMonthCells(year: number, month: number) {
  const first = new Date(year, month - 1, 1);
  const startPad = first.getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: Array<{ dateKey: string | null; day: number | null }> = [];
  for (let i = 0; i < startPad; i += 1) {
    cells.push({ dateKey: null, day: null });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    cells.push({ dateKey: key, day });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ dateKey: null, day: null });
  }
  return cells;
}

export const PERIOD_TIME_LABELS: Record<number, string> = {
  1: '8:50',
  2: '10:40',
  3: '13:10',
  4: '15:05',
  5: '17:00',
  6: '18:55',
  7: '20:40',
};
