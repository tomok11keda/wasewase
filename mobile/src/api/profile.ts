/**
 * Profile API — SPA-compatible `/api/v1/profile/*` and `/api/v1/me/profile/`.
 */

import { apiConfig } from '@/src/api/config';
import { apiRequest } from '@/src/api/client';
import type {
  FollowToggleResult,
  MeProfilePatch,
  MeProfilePayload,
  ProfilePayload,
  TimelinePost,
} from '@/src/api/contracts';
import { mockFetchProfile } from '@/src/mocks/interactions';
import {
  getMockFollowSnapshot,
  mockFetchMeProfile,
  mockFetchProfilePosts,
  mockPatchMeProfile,
  mockToggleFollow,
} from '@/src/mocks/social';

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

function normalizePosts(posts: TimelinePost[]): TimelinePost[] {
  return posts.map((post) => ({
    ...post,
    author: post.author
      ? {
          ...post.author,
          display_name: post.author.display_name || post.author.username || 'ユーザー',
          initial:
            post.author.initial ||
            (post.author.display_name || post.author.username || '?').slice(0, 1),
          avatar_url: post.author.avatar_url || '',
        }
      : null,
  }));
}

export async function fetchProfile(
  profileId: number,
  options?: { signal?: AbortSignal }
): Promise<ProfilePayload> {
  if (useMock()) {
    const payload = await mockFetchProfile(profileId);
    const follow = getMockFollowSnapshot(profileId);
    if (follow && !payload.is_own) {
      return {
        ...payload,
        is_following: follow.is_following,
        follow_state: follow.is_following ? 'following' : 'none',
        stats: {
          ...payload.stats,
          follower_count: follow.follower_count,
        },
      };
    }
    return payload;
  }
  return apiRequest<ProfilePayload>({
    method: 'GET',
    path: `/api/v1/profile/${profileId}/`,
    signal: options?.signal,
  });
}

export async function fetchProfilePosts(
  profileId: number,
  options?: { signal?: AbortSignal }
): Promise<TimelinePost[]> {
  if (useMock()) {
    return normalizePosts(await mockFetchProfilePosts(profileId));
  }
  const data = await apiRequest<{ ok: boolean; posts: TimelinePost[] }>({
    method: 'GET',
    path: `/api/v1/profile/${profileId}/posts/`,
    signal: options?.signal,
  });
  return normalizePosts(data.posts || []);
}

export async function toggleFollow(profileId: number): Promise<FollowToggleResult> {
  if (useMock()) {
    return mockToggleFollow(profileId);
  }
  const data = await apiRequest<{
    ok: boolean;
    is_following: boolean;
    follow_state?: FollowToggleResult['follow_state'];
    follower_count: number;
    action?: string;
  }>({
    method: 'POST',
    path: `/api/v1/profile/${profileId}/follow/`,
  });
  return {
    is_following: Boolean(data.is_following),
    follow_state:
      data.follow_state || (data.is_following ? 'following' : 'none'),
    follower_count: Number(data.follower_count || 0),
    action: data.action ? String(data.action) : undefined,
  };
}

export async function fetchMeProfile(
  options?: { signal?: AbortSignal }
): Promise<MeProfilePayload> {
  if (useMock()) {
    return mockFetchMeProfile();
  }
  return apiRequest<MeProfilePayload>({
    method: 'GET',
    path: '/api/v1/me/profile/',
    signal: options?.signal,
  });
}

export async function patchMeProfile(
  patch: MeProfilePatch
): Promise<MeProfilePayload> {
  if (useMock()) {
    return mockPatchMeProfile(patch);
  }
  return apiRequest<MeProfilePayload>({
    method: 'PATCH',
    path: '/api/v1/me/profile/',
    body: patch,
  });
}
