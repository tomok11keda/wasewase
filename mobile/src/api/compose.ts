/**
 * Timeline compose — SPA-compatible multipart POST `/api/v1/timeline/`.
 */

import { apiConfig } from '@/src/api/config';
import { apiRequest } from '@/src/api/client';
import type { ComposeImageAsset, TimelinePost } from '@/src/api/contracts';
import { mockCreateTimelinePost } from '@/src/mocks/social';

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

function normalizePost(post: TimelinePost): TimelinePost {
  return {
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
  };
}

export async function createTimelinePost(input: {
  body: string;
  image?: ComposeImageAsset | null;
  quoted_post_id?: number | null;
}): Promise<TimelinePost> {
  if (useMock()) {
    return normalizePost(await mockCreateTimelinePost(input));
  }

  const form = new FormData();
  form.append('body', input.body);
  if (input.quoted_post_id != null) {
    form.append('quoted_post_id', String(input.quoted_post_id));
  }
  if (input.image?.uri) {
    const name = input.image.name || 'photo.jpg';
    const type = input.image.type || 'image/jpeg';
    // React Native FormData file shape (uri/name/type).
    form.append('image', {
      uri: input.image.uri,
      name,
      type,
    } as unknown as Blob);
  }

  const data = await apiRequest<{ ok: boolean; post: TimelinePost; error?: string }>({
    method: 'POST',
    path: '/api/v1/timeline/',
    formData: form,
  });
  if (!data.ok || !data.post) {
    throw new Error(data.error || '投稿に失敗しました');
  }
  return normalizePost(data.post);
}
