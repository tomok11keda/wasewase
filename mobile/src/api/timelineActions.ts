/**
 * Timeline mutations + detail — SPA-compatible `/api/v1/timeline/*`.
 */

import { apiConfig } from '@/src/api/config';
import { apiRequest } from '@/src/api/client';
import type {
  CommentCreateResult,
  LikeToggleResult,
  TimelinePostDetail,
} from '@/src/api/contracts';
import {
  mockAddComment,
  mockFetchPostDetail,
  mockToggleLike,
} from '@/src/mocks/interactions';
import {
  mockDeletePost,
  mockFetchQuotePreview,
  mockToggleBookmark,
} from '@/src/mocks/social';
import type { TimelinePost } from '@/src/api/contracts';

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

function normalizeDetail(post: TimelinePostDetail): TimelinePostDetail {
  return {
    ...post,
    comments: post.comments ?? [],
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
  };
}

export async function fetchPostDetail(
  postId: number,
  options?: { signal?: AbortSignal }
): Promise<TimelinePostDetail> {
  if (useMock()) {
    return normalizeDetail(await mockFetchPostDetail(postId));
  }
  const data = await apiRequest<{ ok: boolean; post: TimelinePostDetail }>({
    method: 'GET',
    path: `/api/v1/timeline/${postId}/`,
    signal: options?.signal,
  });
  return normalizeDetail(data.post);
}

export async function toggleLike(postId: number): Promise<LikeToggleResult> {
  if (useMock()) {
    return mockToggleLike(postId);
  }
  const data = await apiRequest<{
    ok: boolean;
    liked: boolean;
    like_count: number;
  }>({
    method: 'POST',
    path: `/api/v1/timeline/${postId}/like/`,
  });
  return { liked: data.liked, like_count: data.like_count };
}

export async function addComment(
  postId: number,
  body: string,
  parentCommentId?: number | null
): Promise<CommentCreateResult> {
  if (useMock()) {
    return mockAddComment(postId, body, parentCommentId);
  }
  const payload: { body: string; parent_comment_id?: number } = { body };
  if (parentCommentId) {
    payload.parent_comment_id = parentCommentId;
  }
  const data = await apiRequest<{
    ok: boolean;
    comment: CommentCreateResult['comment'];
    comment_count: number;
  }>({
    method: 'POST',
    path: `/api/v1/timeline/${postId}/comments/`,
    body: payload,
  });
  return { comment: data.comment, comment_count: data.comment_count };
}

export async function deletePost(postId: number): Promise<void> {
  if (useMock()) {
    await mockDeletePost(postId);
    return;
  }
  const data = await apiRequest<{ ok: boolean; error?: string }>({
    method: 'DELETE',
    path: `/api/v1/timeline/${postId}/`,
  });
  if (!data.ok) {
    throw new Error(data.error || '削除に失敗しました');
  }
}

export async function toggleBookmark(
  postId: number
): Promise<{ bookmarked: boolean }> {
  if (useMock()) {
    const data = await mockToggleBookmark(postId);
    return { bookmarked: data.bookmarked };
  }
  const data = await apiRequest<{ ok: boolean; bookmarked: boolean }>({
    method: 'POST',
    path: `/api/v1/timeline/${postId}/bookmark/`,
  });
  return { bookmarked: Boolean(data.bookmarked) };
}

export async function fetchQuotePreview(
  postId: number,
  options?: { signal?: AbortSignal }
): Promise<TimelinePost> {
  if (useMock()) {
    const data = await mockFetchQuotePreview(postId);
    return data.quoted_post;
  }
  const data = await apiRequest<{ ok: boolean; quoted_post: TimelinePost }>({
    method: 'GET',
    path: `/api/v1/timeline/${postId}/quote/`,
    signal: options?.signal,
  });
  return data.quoted_post;
}
