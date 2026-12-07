/**
 * Courses API — discover, search, offering detail, enroll, talk, reviews.
 */

import { apiRequest } from '@/src/api/client';
import { apiConfig } from '@/src/api/config';
import {
  mockCourseOfferingDetail,
  mockCourseReviews,
  mockCoursesDiscover,
  mockCoursesSearch,
  mockEnrollCourseOffering,
  mockLeaveCourseTalk,
  mockOpenCourseTalk,
  mockPostCourseReview,
  mockCourseTalkMessages,
  mockDeleteCourseTalkMessage,
  mockSendCourseTalkMessage,
  mockUnenrollCourseOffering,
  type CourseDiscoverResponse,
  type CourseEnrollResult,
  type CourseLeaveTalkResult,
  type CourseOfferingDetailResponse,
  type CourseReviewInput,
  type CourseReviewPostResult,
  type CourseReviewsResponse,
  type CourseSearchResponse,
  type CourseTalkDeleteResult,
  type CourseTalkMessagesPage,
  type CourseTalkPayload,
  type CourseTalkSendResult,
  type CourseUnenrollResult,
} from '@/src/mocks/studentLife';

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

export type {
  CourseDiscoverResponse,
  CourseEnrollResult,
  CourseLeaveTalkResult,
  CourseOfferingDetailResponse,
  CourseReviewInput,
  CourseReviewPostResult,
  CourseReviewsResponse,
  CourseSearchResponse,
  CourseTalkDeleteResult,
  CourseTalkMessagesPage,
  CourseTalkPayload,
  CourseTalkSendResult,
  CourseUnenrollResult,
};

export async function fetchCoursesDiscover(options?: {
  signal?: AbortSignal;
}): Promise<CourseDiscoverResponse> {
  if (useMock()) {
    return mockCoursesDiscover();
  }
  return apiRequest<CourseDiscoverResponse>({
    method: 'GET',
    path: '/api/v1/courses/discover/',
    signal: options?.signal,
  });
}

export async function fetchCoursesSearch(
  params: {
    q?: string;
    limit?: number;
    day?: number;
    period?: number;
    period_kind?: string;
    semester?: string;
    year?: number;
  } = {},
  options?: { signal?: AbortSignal }
): Promise<CourseSearchResponse> {
  if (useMock()) {
    return mockCoursesSearch(params.q ?? '');
  }
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.day != null) qs.set('day', String(params.day));
  if (params.period != null) qs.set('period', String(params.period));
  if (params.period_kind) qs.set('period_kind', params.period_kind);
  if (params.semester) qs.set('semester', params.semester);
  if (params.year != null) qs.set('year', String(params.year));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<CourseSearchResponse>({
    method: 'GET',
    path: `/api/v1/courses/search/${suffix}`,
    signal: options?.signal,
  });
}

export async function fetchCourseOfferingDetail(
  offeringId: number,
  options?: { signal?: AbortSignal }
): Promise<CourseOfferingDetailResponse> {
  if (useMock()) {
    return mockCourseOfferingDetail(offeringId);
  }
  return apiRequest<CourseOfferingDetailResponse>({
    method: 'GET',
    path: `/api/v1/courses/offerings/${offeringId}/`,
    signal: options?.signal,
  });
}

export async function fetchCourseReviews(
  offeringId: number,
  options?: { signal?: AbortSignal }
): Promise<CourseReviewsResponse> {
  if (useMock()) {
    return mockCourseReviews(offeringId);
  }
  return apiRequest<CourseReviewsResponse>({
    method: 'GET',
    path: `/api/v1/courses/offerings/${offeringId}/reviews/`,
    signal: options?.signal,
  });
}

export async function enrollCourseOffering(
  offeringId: number,
  input: { slot_key?: string; add_meeting?: boolean } = {}
): Promise<CourseEnrollResult> {
  if (useMock()) {
    return mockEnrollCourseOffering(offeringId, input);
  }
  return apiRequest<CourseEnrollResult>({
    method: 'POST',
    path: `/api/v1/courses/offerings/${offeringId}/enroll/`,
    body: {
      ...(input.slot_key ? { slot_key: input.slot_key } : {}),
      ...(input.add_meeting ? { add_meeting: true } : {}),
    },
  });
}

export async function unenrollCourseOffering(
  offeringId: number
): Promise<CourseUnenrollResult> {
  if (useMock()) {
    return mockUnenrollCourseOffering(offeringId);
  }
  return apiRequest<CourseUnenrollResult>({
    method: 'POST',
    path: `/api/v1/courses/offerings/${offeringId}/unenroll/`,
  });
}

/** GET|POST open talk — lazy create + auto-join; returns room + messages. */
export async function openCourseTalk(
  offeringId: number,
  options?: { signal?: AbortSignal; method?: 'GET' | 'POST' }
): Promise<CourseTalkPayload> {
  if (useMock()) {
    return mockOpenCourseTalk(offeringId);
  }
  return apiRequest<CourseTalkPayload>({
    method: options?.method ?? 'POST',
    path: `/api/v1/courses/offerings/${offeringId}/talk/`,
    signal: options?.signal,
  });
}

/** GET room by id (member only) — used when deep-linking without offering cache. */
export async function fetchCourseTalkRoom(
  roomId: number,
  options?: { signal?: AbortSignal }
): Promise<CourseTalkPayload> {
  if (useMock()) {
    // Mock rooms use deterministic ids derived from offering (see studentLife mocks).
    const offeringId = roomId >= 9000 ? roomId - 9000 : 801;
    return mockOpenCourseTalk(offeringId);
  }
  return apiRequest<CourseTalkPayload>({
    method: 'GET',
    path: `/api/v1/courses/talk/${roomId}/`,
    signal: options?.signal,
  });
}

export async function leaveCourseTalk(
  offeringId: number
): Promise<CourseLeaveTalkResult> {
  if (useMock()) {
    return mockLeaveCourseTalk(offeringId);
  }
  return apiRequest<CourseLeaveTalkResult>({
    method: 'POST',
    path: `/api/v1/courses/offerings/${offeringId}/talk/leave/`,
  });
}

export async function fetchCourseTalkMessages(
  roomId: number,
  opts?: { before?: number; signal?: AbortSignal }
): Promise<CourseTalkMessagesPage> {
  if (useMock()) {
    return mockCourseTalkMessages(roomId, { before: opts?.before });
  }
  const qs =
    opts?.before != null ? `?before=${encodeURIComponent(String(opts.before))}` : '';
  return apiRequest<CourseTalkMessagesPage>({
    method: 'GET',
    path: `/api/v1/courses/talk/${roomId}/messages/${qs}`,
    signal: opts?.signal,
  });
}

export async function sendCourseTalkMessage(
  roomId: number,
  body: string
): Promise<CourseTalkSendResult> {
  if (useMock()) {
    return mockSendCourseTalkMessage(roomId, body);
  }
  return apiRequest<CourseTalkSendResult>({
    method: 'POST',
    path: `/api/v1/courses/talk/${roomId}/messages/send/`,
    body: { body },
  });
}

/** Soft-delete own talk message. Backend rejects others with 403. */
export async function deleteCourseTalkMessage(
  roomId: number,
  messageId: number
): Promise<CourseTalkDeleteResult> {
  if (useMock()) {
    return mockDeleteCourseTalkMessage(roomId, messageId);
  }
  return apiRequest<CourseTalkDeleteResult>({
    method: 'POST',
    path: `/api/v1/courses/talk/${roomId}/messages/${messageId}/delete/`,
    body: {},
  });
}

export async function postCourseReview(
  offeringId: number,
  input: CourseReviewInput
): Promise<CourseReviewPostResult> {
  if (useMock()) {
    return mockPostCourseReview(offeringId, input);
  }
  return apiRequest<CourseReviewPostResult>({
    method: 'POST',
    path: `/api/v1/courses/offerings/${offeringId}/reviews/`,
    body: {
      overall_rating: input.overall_rating,
      difficulty_rating: input.difficulty_rating,
      workload_rating: input.workload_rating,
      attendance_rating: input.attendance_rating,
      exam_rating: input.exam_rating,
      ...(input.comment != null ? { comment: input.comment } : {}),
    },
  });
}
