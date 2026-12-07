import type { MockDiscoverGate, MockDiscoverService } from './types';

export const MOCK_DISCOVER_GATES: MockDiscoverGate[] = [
  {
    id: 'communities',
    title: '匿名コミュニティ',
    hint: '相談・口コミボード',
  },
  {
    id: 'accounts',
    title: '学生団体・アカウント',
    hint: '団体名・ユーザーを検索',
  },
  {
    id: 'courses',
    title: '授業',
    hint: '履修中・トーク・口コミ',
  },
  {
    id: 'flea',
    title: 'フリマ',
    hint: '将来は見つける内セクションへ',
  },
];

/** Fictional promos for UI layout only — not production inventory. */
export const MOCK_DISCOVER_SERVICES: MockDiscoverService[] = [
  {
    id: 101,
    badge: 'スポンサー',
    sponsorName: '架空カフェ合同会社',
    title: '【モック】キャンパス近くの勉強カフェ',
    description: 'ネイティブUI検証用の架空カードです。',
  },
  {
    id: 102,
    badge: '公式からのお知らせ',
    sponsorName: 'わせわせ運営',
    title: '【モック】公式プロモーション枠',
    description: '本番には接続しません。',
  },
];
