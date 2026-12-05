/**
 * Local-only mocks for compose / delete / profile posts / follow / me profile.
 * Never hits production.
 */

import type {
  ComposeImageAsset,
  FollowToggleResult,
  MeProfilePayload,
  MeProfilePatch,
  TimelinePost,
} from '@/src/api/contracts';
import { MOCK_HOME_FEED } from '@/src/mocks/homeFeed';

const deletedPostIds = new Set<number>();
const createdPosts: TimelinePost[] = [];
let nextCreatedId = 50_000;

const followStore = new Map<
  number,
  { is_following: boolean; follower_count: number }
>();

let meProfile: MeProfilePayload = {
  ok: true,
  profile: {
    id: 1,
    username: 'demo_taro',
    name: 'デモ太郎',
    display_name: 'デモ太郎',
    bio: '【モック】プロフィール編集できます。',
    avatar_url: '',
    initial: 'デ',
    department: '政治経済学部',
    grade: '学部2年',
    department_grade: '政治経済学部 学部2年',
  },
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapFeedAuthorPosts(profileId: number): TimelinePost[] {
  return MOCK_HOME_FEED.filter((p) => p.author.id === profileId).map((raw) => ({
    id: raw.id,
    body: raw.body,
    created_at: new Date(Date.now() - raw.id * 120_000).toISOString(),
    course_name: '',
    professor_name: '',
    faculty: '',
    image_url: null,
    like_count: raw.likeCount,
    comment_count: raw.commentCount,
    quote_count: 0,
    view_count: 0,
    user_has_liked: false,
    user_has_bookmarked: false,
    can_delete: profileId === 1,
    author: {
      id: raw.author.id,
      username: raw.author.handle,
      display_name: raw.author.displayName,
      avatar_url: '',
      initial: raw.author.initial,
      is_operator_verified: false,
    },
  }));
}

/** Created posts for home timeline merge (newest first). */
export function getMockCreatedPosts(): TimelinePost[] {
  return createdPosts.filter((p) => !deletedPostIds.has(p.id));
}

export function isMockPostDeleted(postId: number): boolean {
  return deletedPostIds.has(postId);
}

export function findMockCreatedPost(postId: number): TimelinePost | null {
  if (deletedPostIds.has(postId)) return null;
  return createdPosts.find((p) => p.id === postId) ?? null;
}

export async function mockCreateTimelinePost(input: {
  body: string;
  image?: ComposeImageAsset | null;
  quoted_post_id?: number | null;
}): Promise<TimelinePost> {
  await delay(40);
  const trimmed = input.body.trim();
  if (!trimmed && !input.image?.uri && input.quoted_post_id == null) {
    throw Object.assign(new Error('validation_failed'), {
      status: 400,
      code: 'validation_failed',
    });
  }
  const profile = meProfile.profile;
  const quotePrefix =
    input.quoted_post_id != null ? `❝ 引用 #${input.quoted_post_id}\n` : '';
  const post: TimelinePost = {
    id: ++nextCreatedId,
    body: quotePrefix + (trimmed || '（画像）'),
    created_at: new Date().toISOString(),
    course_name: '',
    professor_name: '',
    faculty: '',
    image_url: input.image?.uri ?? null,
    like_count: 0,
    comment_count: 0,
    quote_count: 0,
    view_count: 0,
    user_has_liked: false,
    user_has_bookmarked: false,
    can_delete: true,
    author: {
      id: profile.id,
      username: profile.username,
      display_name: profile.display_name || profile.name,
      avatar_url: profile.avatar_url || '',
      initial: profile.initial || (profile.name || '?').slice(0, 1),
      is_operator_verified: false,
    },
  };
  createdPosts.unshift(post);
  return post;
}

export async function mockDeletePost(postId: number): Promise<void> {
  await delay(30);
  const created = createdPosts.find((p) => p.id === postId);
  const fromFeed = MOCK_HOME_FEED.some((p) => p.id === postId);
  if (!created && !fromFeed && !findExpandedMockId(postId)) {
    throw Object.assign(new Error('not_found'), { status: 404, code: 'not_found' });
  }
  if (created && !created.can_delete) {
    throw Object.assign(new Error('forbidden'), { status: 403, code: 'forbidden' });
  }
  deletedPostIds.add(postId);
}

function findExpandedMockId(postId: number): boolean {
  const baseId = ((postId - 1) % 1000) + 1;
  return MOCK_HOME_FEED.some((p) => p.id === baseId) || postId <= 5;
}

export async function mockFetchProfilePosts(
  profileId: number
): Promise<TimelinePost[]> {
  await delay(40);
  const fromCreated = getMockCreatedPosts().filter(
    (p) => p.author?.id === profileId
  );
  const fromFeed = mapFeedAuthorPosts(profileId).filter(
    (p) => !deletedPostIds.has(p.id)
  );
  // Own mock user (id 1) primarily shows composed posts; feed authors keep theirs.
  if (profileId === 1) {
    return [...fromCreated, ...fromFeed];
  }
  return [...fromCreated, ...fromFeed];
}

export async function mockToggleFollow(
  profileId: number
): Promise<FollowToggleResult> {
  await delay(30);
  if (profileId === 1) {
    throw Object.assign(new Error('forbidden'), { status: 403, code: 'forbidden' });
  }
  const prev = followStore.get(profileId) ?? {
    is_following: false,
    follower_count: 12,
  };
  const next = {
    is_following: !prev.is_following,
    follower_count: prev.is_following
      ? Math.max(0, prev.follower_count - 1)
      : prev.follower_count + 1,
  };
  followStore.set(profileId, next);
  return {
    is_following: next.is_following,
    follow_state: next.is_following ? 'following' : 'none',
    follower_count: next.follower_count,
    action: next.is_following ? 'follow' : 'unfollow',
  };
}

export function getMockFollowSnapshot(profileId: number): {
  is_following: boolean;
  follower_count: number;
} | null {
  return followStore.get(profileId) ?? null;
}

export async function mockFetchMeProfile(): Promise<MeProfilePayload> {
  await delay(30);
  return {
    ok: true,
    profile: { ...meProfile.profile },
  };
}

export async function mockPatchMeProfile(
  patch: MeProfilePatch & { avatar_uri?: string | null }
): Promise<MeProfilePayload> {
  await delay(40);
  const next = { ...meProfile.profile };
  if (typeof patch.name === 'string') {
    next.name = patch.name;
    next.display_name = patch.name;
    next.initial = (patch.name || '?').slice(0, 1);
  }
  if (typeof patch.bio === 'string') {
    next.bio = patch.bio;
  }
  if (typeof patch.user_id === 'string') {
    const handle = patch.user_id.trim().replace(/^@/, '');
    if (handle.length < 3) {
      throw Object.assign(new Error('validation_failed'), {
        status: 400,
        code: 'validation_failed',
      });
    }
    next.username = handle;
  }
  if (typeof patch.department === 'string') {
    next.department = patch.department;
  }
  if (typeof patch.grade === 'string') {
    next.grade = patch.grade;
  }
  if (typeof patch.avatar_uri === 'string' && patch.avatar_uri) {
    next.avatar_url = patch.avatar_uri;
  }
  next.department_grade = [next.department, next.grade].filter(Boolean).join(' ');
  meProfile = { ok: true, profile: next };
  return mockFetchMeProfile();
}

const bookmarkStore = new Map<number, boolean>();
const blockStore = new Map<number, boolean>();

export async function mockToggleBookmark(
  postId: number
): Promise<{ ok: true; bookmarked: boolean }> {
  await delay(30);
  const next = !bookmarkStore.get(postId);
  bookmarkStore.set(postId, next);
  return { ok: true, bookmarked: next };
}

export function getMockBookmark(postId: number): boolean {
  return Boolean(bookmarkStore.get(postId));
}

export async function mockFetchProfileBookmarks(
  profileId: number
): Promise<{ ok: true; posts: TimelinePost[]; meta: Record<string, unknown> }> {
  await delay(40);
  if (profileId !== 1) {
    throw Object.assign(new Error('forbidden'), { status: 403, code: 'forbidden' });
  }
  const posts = [
    ...getMockCreatedPosts(),
    ...mapFeedAuthorPosts(42),
  ]
    .filter((p) => bookmarkStore.get(p.id))
    .map((p) => ({ ...p, user_has_bookmarked: true }));
  // Seed one bookmark when empty so the screen is demonstrable offline.
  if (!posts.length) {
    const seed = mapFeedAuthorPosts(42)[0];
    if (seed) {
      bookmarkStore.set(seed.id, true);
      return {
        ok: true,
        posts: [{ ...seed, user_has_bookmarked: true }],
        meta: {},
      };
    }
  }
  return { ok: true, posts, meta: {} };
}

export async function mockToggleBlock(
  profileId: number
): Promise<{ ok: true; is_blocked: boolean }> {
  await delay(30);
  if (profileId === 1) {
    throw Object.assign(new Error('own_user'), { status: 400, code: 'own_user' });
  }
  const next = !blockStore.get(profileId);
  blockStore.set(profileId, next);
  return { ok: true, is_blocked: next };
}

export function getMockBlock(profileId: number): boolean {
  return Boolean(blockStore.get(profileId));
}

export async function mockFetchQuotePreview(
  postId: number
): Promise<{ ok: true; quoted_post: TimelinePost }> {
  await delay(30);
  const fromCreated = findMockCreatedPost(postId);
  const fromFeed = MOCK_HOME_FEED.find((p) => p.id === postId);
  if (fromCreated) {
    return { ok: true, quoted_post: fromCreated };
  }
  if (!fromFeed) {
    throw Object.assign(new Error('not_quotable'), {
      status: 404,
      code: 'not_quotable',
    });
  }
  return {
    ok: true,
    quoted_post: {
      id: fromFeed.id,
      body: fromFeed.body,
      created_at: new Date().toISOString(),
      course_name: '',
      professor_name: '',
      faculty: '',
      image_url: null,
      like_count: fromFeed.likeCount,
      comment_count: fromFeed.commentCount,
      quote_count: 0,
      view_count: 0,
      user_has_liked: false,
      user_has_bookmarked: false,
      can_delete: false,
      author: {
        id: fromFeed.author.id,
        username: fromFeed.author.handle,
        display_name: fromFeed.author.displayName,
        avatar_url: '',
        initial: fromFeed.author.initial,
        is_operator_verified: false,
      },
    },
  };
}
