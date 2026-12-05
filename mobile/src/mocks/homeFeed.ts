import type { MockFeedPost } from './types';

/** Fictional local-only posts. Never sent to production APIs. */
export const MOCK_HOME_FEED: MockFeedPost[] = [
  {
    id: 1,
    body: '【モック】今週のゼミ資料、共有ドライブに上げました。',
    createdAtLabel: '12分前',
    likeCount: 4,
    commentCount: 1,
    author: {
      id: 11,
      displayName: 'デモ太郎',
      handle: 'demo_taro',
      initial: 'デ',
    },
  },
  {
    id: 2,
    body: '【モック】戸山キャンパス付近で良い勉強スポットあったら教えてほしい。',
    createdAtLabel: '34分前',
    likeCount: 9,
    commentCount: 3,
    author: {
      id: 12,
      displayName: '早稲花子',
      handle: 'waseda_hanako',
      initial: '早',
    },
  },
  {
    id: 3,
    body: '【モック】授業の課題提出、今夜23:59までです。忘れずに。',
    createdAtLabel: '1時間前',
    likeCount: 2,
    commentCount: 0,
    author: {
      id: 13,
      displayName: '理工の人',
      handle: 'riko_san',
      initial: '理',
    },
  },
  {
    id: 4,
    body: '【モック】サークル新歓のチラシデザイン、フィードバック募集中。',
    createdAtLabel: '2時間前',
    likeCount: 15,
    commentCount: 6,
    author: {
      id: 14,
      displayName: '文化会スタッフ',
      handle: 'bunkakai',
      initial: '文',
    },
  },
  {
    id: 5,
    body: '【モック】FlashList のスクロール体感を確認するためのダミー投稿です。',
    createdAtLabel: '3時間前',
    likeCount: 1,
    commentCount: 0,
    author: {
      id: 15,
      displayName: 'モバイル検証',
      handle: 'mobile_qa',
      initial: 'モ',
    },
  },
];
