/**
 * Courses API — discover, search, offering detail, reviews list.
 */

import { apiRequest } from '@/src/api/client';
import { apiConfig } from '@/src/api/config';
import {
  mockCourseOfferingDetail,
  mockCourseReviews,
  mockCoursesDiscover,
  mockCoursesSearch,
  type CourseDiscoverResponse,
  type CourseOfferingDetailResponse,
  type CourseReviewsResponse,
  type CourseSearchResponse,
} from '@/src/mocks/studentLife';

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

export type {
  CourseDiscoverResponse,
  CourseOfferingDetailResponse,
  CourseReviewsResponse,
  CourseSearchResponse,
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
  params: { q?: string; limit?: number } = {},
  options?: { signal?: AbortSignal }
): Promise<CourseSearchResponse> {
  if (useMock()) {
    return mockCoursesSearch(params.q ?? '');
  }
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.limit) qs.set('limit', String(params.limit));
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
