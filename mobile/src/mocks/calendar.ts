import type {
  CalendarEvent,
  CalendarEventInput,
  CalendarMonthPayload,
} from '@/src/api/calendar';
import { DEFAULT_CALENDAR_CATEGORIES } from '@/src/api/calendar';

let nextId = 100;
const store = new Map<number, CalendarEvent>();

function categoryLabel(value: string): string {
  return (
    DEFAULT_CALENDAR_CATEGORIES.find((c) => c.value === value)?.label ?? 'その他'
  );
}

function seedIfEmpty(year: number, month: number) {
  if (store.size > 0) return;
  const day = `${year}-${String(month).padStart(2, '0')}-15`;
  const event: CalendarEvent = {
    id: nextId++,
    title: 'ゼミ発表準備',
    date: day,
    start_time: '13:00',
    end_time: '14:00',
    memo: 'モック予定',
    category: 'seminar',
    category_label: 'ゼミ',
    updated_at: new Date().toISOString(),
  };
  store.set(event.id, event);
}

export function resetCalendarMocks() {
  store.clear();
  nextId = 100;
}

export async function mockFetchCalendarMonth(
  year: number,
  month: number
): Promise<CalendarMonthPayload> {
  seedIfEmpty(year, month);
  const events = [...store.values()]
    .filter((e) => {
      const [y, m] = e.date.split('-').map(Number);
      return y === year && m === month;
    })
    .sort((a, b) =>
      a.date === b.date
        ? (a.start_time || '').localeCompare(b.start_time || '')
        : a.date.localeCompare(b.date)
    );
  const by_date: Record<string, CalendarEvent[]> = {};
  const dots: CalendarMonthPayload['dots'] = {};
  for (const event of events) {
    by_date[event.date] = by_date[event.date] || [];
    by_date[event.date].push(event);
  }
  for (const [key, rows] of Object.entries(by_date)) {
    const titles = rows.slice(0, 2).map((r) => r.title);
    dots[key] = {
      count: rows.length,
      titles,
      extra: Math.max(0, rows.length - titles.length),
    };
  }
  return {
    ok: true,
    year,
    month,
    events,
    by_date,
    dots,
    course_exceptions: [],
    categories: [...DEFAULT_CALENDAR_CATEGORIES],
  };
}

export async function mockCreateCalendarEvent(
  input: CalendarEventInput
): Promise<CalendarEvent> {
  const title = (input.title || '').trim();
  if (!title) throw new Error('title_required');
  if (!input.date) throw new Error('date_invalid');
  const category = (input.category || 'other').trim() || 'other';
  const event: CalendarEvent = {
    id: nextId++,
    title: title.slice(0, 120),
    date: input.date.slice(0, 10),
    start_time: (input.start_time || '').trim(),
    end_time: (input.end_time || '').trim(),
    memo: (input.memo || '').trim().slice(0, 2000),
    category,
    category_label: categoryLabel(category),
    updated_at: new Date().toISOString(),
  };
  store.set(event.id, event);
  return event;
}

export async function mockUpdateCalendarEvent(
  id: number,
  input: CalendarEventInput
): Promise<CalendarEvent> {
  const existing = store.get(id);
  if (!existing) throw new Error('not_found');
  const title = (input.title || '').trim();
  if (!title) throw new Error('title_required');
  const category = (input.category || existing.category || 'other').toString();
  const next: CalendarEvent = {
    ...existing,
    title: title.slice(0, 120),
    date: (input.date || existing.date).slice(0, 10),
    start_time: (input.start_time ?? existing.start_time).trim(),
    end_time: (input.end_time ?? existing.end_time).trim(),
    memo: (input.memo ?? existing.memo).trim().slice(0, 2000),
    category,
    category_label: categoryLabel(category),
    updated_at: new Date().toISOString(),
  };
  store.set(id, next);
  return next;
}

export async function mockDeleteCalendarEvent(id: number): Promise<void> {
  if (!store.has(id)) throw new Error('not_found');
  store.delete(id);
}
