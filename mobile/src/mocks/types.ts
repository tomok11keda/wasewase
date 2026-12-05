export type MockAuthor = {
  id: number;
  displayName: string;
  handle: string;
  initial: string;
};

export type MockFeedPost = {
  id: number;
  body: string;
  createdAtLabel: string;
  likeCount: number;
  commentCount: number;
  author: MockAuthor;
};

export type MockDiscoverGate = {
  id: 'communities' | 'accounts' | 'courses' | 'flea';
  title: string;
  hint: string;
};

export type MockDiscoverService = {
  id: number;
  badge: 'スポンサー' | '公式からのお知らせ';
  sponsorName: string;
  title: string;
  description: string;
};
