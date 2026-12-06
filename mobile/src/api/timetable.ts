/**
 * Timetable API — `/api/timetable/slots/`, `/api/timetable/user/<pk>/`,
 * `/api/timetable/slot/`, visibility.
 */

import { apiRequest, ApiClientError } from '@/src/api/client';
import { apiConfig } from '@/src/api/config';
import {
  mockFetchUserTimetableSlots,
  mockSaveTimetableSlot,
  mockSetTimetableVisibility,
  mockTimetableSlots,
  type PublicTimetableSlotsResponse,
  type TimetableSlotEntry,
  type TimetableSlotSaveResult,
  type TimetableSlotsResponse,
} from '@/src/mocks/studentLife';

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

export type {
  PublicTimetableSlotsResponse,
  TimetableSlotEntry,
  TimetableSlotSaveResult,
  TimetableSlotsResponse,
};

export const TIMETABLE_DAYS = ['月', '火', '水', '木', '金', '土'] as const;
export const TIMETABLE_PERIODS = [1, 2, 3, 4, 5, 6, 7] as const;

export function slotKeyFor(period: number, dayIndex: number): string {
  return `p${period}-d${dayIndex}`;
}

export function parseSlotKey(
  slotKey: string
): { kind: 'period' | 'od'; number: number; dayIndex: number } | null {
  const match = /^(p|od)(\d+)-d(\d+)$/.exec(slotKey.trim());
  if (!match) return null;
  const dayIndex = Number(match[3]);
  if (dayIndex < 0 || dayIndex >= TIMETABLE_DAYS.length) return null;
  return {
    kind: match[1] === 'od' ? 'od' : 'period',
    number: Number(match[2]),
    dayIndex,
  };
}

export async function fetchTimetableSlots(options?: {
  signal?: AbortSignal;
}): Promise<TimetableSlotsResponse> {
  if (useMock()) {
    return mockTimetableSlots();
  }
  return apiRequest<TimetableSlotsResponse>({
    method: 'GET',
    path: '/api/timetable/slots/',
    signal: options?.signal,
  });
}

/** Other-user (or self) public timetable. Privacy failures surface as code `private`. */
export async function fetchUserTimetableSlots(
  userPk: number,
  options?: { signal?: AbortSignal }
): Promise<PublicTimetableSlotsResponse> {
  if (useMock()) {
    return mockFetchUserTimetableSlots(userPk);
  }
  try {
    const data = await apiRequest<PublicTimetableSlotsResponse>({
      method: 'GET',
      path: `/api/timetable/user/${userPk}/`,
      signal: options?.signal,
    });
    if (!data.ok) {
      throw new ApiClientError({
        status: 404,
        code: 'private',
        message: 'private',
      });
    }
    return data;
  } catch (err) {
    if (err instanceof ApiClientError && err.code === 'private') {
      throw err;
    }
    throw err;
  }
}

export async function saveTimetableSlot(input: {
  slot_key: string;
  name: string;
  room: string;
  credits?: string;
  memo?: string;
}): Promise<TimetableSlotSaveResult> {
  if (useMock()) {
    return mockSaveTimetableSlot(input);
  }
  return apiRequest<TimetableSlotSaveResult>({
    method: 'POST',
    path: '/api/timetable/slot/',
    body: {
      slot_key: input.slot_key,
      name: input.name,
      room: input.room,
      credits: input.credits ?? '',
      memo: input.memo ?? '',
    },
  });
}

export async function setTimetableVisibility(
  isPublic?: boolean
): Promise<{
  is_timetable_public: boolean;
  isTimetablePublic: boolean;
  label: string;
}> {
  if (useMock()) {
    return mockSetTimetableVisibility(isPublic);
  }
  return apiRequest({
    method: 'POST',
    path: '/api/timetable/visibility/',
    body:
      typeof isPublic === 'boolean' ? { is_public: isPublic } : undefined,
  });
}
