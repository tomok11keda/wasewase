/**
 * Local-only mock data for post detail / likes / comments / profile.
 * Never hits production.
 */

import type {
  CommentCreateResult,
  LikeToggleResult,
  ProfilePayload,
  TimelineComment,
  TimelinePostDetail,
} from '@/src/api/contracts';
import { MOCK_HOME_FEED } from '@/src/mocks/homeFeed';
import {
  findMockCreatedPost,
  getMockFollowSnapshot,
  isMockPostDeleted,
} from '@/src/mocks/social';

const likeState = new Map<number, { liked: boolean; like_count: number }>();
const commentStore = new Map<number, TimelineComment[]>();
let nextCommentId = 9000;

function basePost(id: number): TimelinePostDetail | null {
  if (isMockPostDeleted(id)) {
    return null;
  }
  const created = findMockCreatedPost(id);
  if (created) {
    const likes = likeState.get(id) ?? {
      liked: created.user_has_liked,
      like_count: created.like_count,
    };
    const comments = commentStore.get(id) ?? [];
    if (!commentStore.has(id)) commentStore.set(id, comments);
    return {
      ...created,
      like_count: likes.like_count,
      user_has_liked: likes.liked,
      comment_count: comments.filter((c) => !c.is_deleted).length,
      comments,
    };
  }
  const page = Math.floor((id - 1) / 1000);
  const baseId = id - page * 1000;
  const raw = MOCK_HOME_FEED.find((p) => p.id === baseId);
  if (!raw) return null;
  const likes = likeState.get(id) ?? {
    liked: false,
    like_count: raw.likeCount,
  };
  const comments = commentStore.get(id) ?? seedComments(id, raw.commentCount, raw);
  return {
    id,
    body: page === 0 ? raw.body : `${raw.body}（ページ ${page + 1}）`,
    created_at: new Date(Date.now() - id * 60_000).toISOString(),
    course_name: '',
    professor_name: '',
    faculty: '',
    image_url: null,
    like_count: likes.like_count,
    comment_count: comments.filter((c) => !c.is_deleted).length,
    quote_count: 0,
    view_count: 0,
    user_has_liked: likes.liked,
    user_has_bookmarked: false,
    can_delete: false,
    author: {
      id: raw.author.id,
      username: raw.author.handle,
      display_name: raw.author.displayName,
      avatar_url: '',
      initial: raw.author.initial,
      is_operator_verified: false,
    },
    comments,
  };
}

function seedComments(
  postId: number,
  count: number,
  raw: (typeof MOCK_HOME_FEED)[number]
): TimelineComment[] {
  const comments: TimelineComment[] = [];
  for (let i = 0; i < Math.min(count, 3); i += 1) {
    comments.push({
      id: postId * 100 + i,
      body: `【モック】返信 ${i + 1} — ${raw.author.displayName} さんへ`,
      created_at: new Date(Date.now() - (i + 1) * 120_000).toISOString(),
      can_delete: false,
      author: {
        id: 100 + i,
        username: `mock_reply_${i}`,
        display_name: `返信ユーザー${i + 1}`,
        avatar_url: '',
        initial: '返',
        is_operator_verified: false,
      },
      parent_comment_id: null,
      reply_to: null,
      is_deleted: false,
      reply_count: 0,
    });
  }
  commentStore.set(postId, comments);
  return comments;
}

export async function mockFetchPostDetail(
  postId: number
): Promise<TimelinePostDetail> {
  await delay(40);
  const post = basePost(postId);
  if (!post) {
    throw Object.assign(new Error('not_found'), { status: 404, code: 'not_found' });
  }
  return post;
}

export async function mockToggleLike(postId: number): Promise<LikeToggleResult> {
  await delay(30);
  const post = basePost(postId);
  if (!post) {
    throw Object.assign(new Error('not_found'), { status: 404, code: 'not_found' });
  }
  const next = {
    liked: !post.user_has_liked,
    like_count: post.user_has_liked
      ? Math.max(0, post.like_count - 1)
      : post.like_count + 1,
  };
  likeState.set(postId, next);
  return next;
}

export async function mockAddComment(
  postId: number,
  body: string,
  parentCommentId?: number | null
): Promise<CommentCreateResult> {
  await delay(40);
  const post = basePost(postId);
  if (!post) {
    throw Object.assign(new Error('not_found'), { status: 404, code: 'not_found' });
  }
  const trimmed = body.trim();
  if (!trimmed) {
    throw Object.assign(new Error('validation_failed'), {
      status: 400,
      code: 'validation_failed',
    });
  }
  const comment: TimelineComment = {
    id: ++nextCommentId,
    body: trimmed,
    created_at: new Date().toISOString(),
    can_delete: true,
    author: {
      id: 1,
      username: 'demo_taro',
      display_name: 'デモ太郎',
      avatar_url: '',
      initial: 'デ',
      is_operator_verified: false,
    },
    parent_comment_id: parentCommentId ?? null,
    reply_to: null,
    is_deleted: false,
    reply_count: 0,
  };
  const list = [...(commentStore.get(postId) ?? post.comments ?? []), comment];
  commentStore.set(postId, list);
  return {
    comment,
    comment_count: list.filter((c) => !c.is_deleted).length,
  };
}

export async function mockFetchProfile(profileId: number): Promise<ProfilePayload> {
  await delay(40);
  const fromFeed = MOCK_HOME_FEED.find((p) => p.author.id === profileId);
  const display =
    profileId === 1
      ? 'デモ太郎'
      : fromFeed?.author.displayName ?? `ユーザー${profileId}`;
  const username =
    profileId === 1
      ? 'demo_taro'
      : fromFeed?.author.handle ?? `user_${profileId}`;
  const follow = getMockFollowSnapshot(profileId);
  const isOwn = profileId === 1;
  const isFollowing = follow?.is_following ?? false;
  return {
    ok: true,
    user: {
      id: profileId,
      username,
      display_name: display,
      avatar_url: '',
      initial: display.slice(0, 1),
      bio: '【モック】プロフィールです。本番APIには接続しません。',
      department: '政治経済学部',
      grade: '学部2年',
      department_grade: '政治経済学部 学部2年',
      is_operator_verified: false,
    },
    stats: {
      post_count: MOCK_HOME_FEED.filter((p) => p.author.id === profileId).length || 3,
      product_count: 0,
      follower_count: follow?.follower_count ?? 12,
      following_count: 8,
      left_label: '投稿',
      left_count: 3,
    },
    is_own: isOwn,
    is_following: isFollowing,
    is_private: false,
    follow_state: isOwn ? 'self' : isFollowing ? 'following' : 'none',
    can_view_content: true,
    // Mirror Cap/Django: private timetable for profileId 99 only in mocks.
    can_view_timetable: isOwn || profileId !== 99,
    is_timetable_public: isOwn ? false : profileId !== 99,
    is_blocked: false,
    can_send_dm: !isOwn,
    dm_room_id: null,
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
