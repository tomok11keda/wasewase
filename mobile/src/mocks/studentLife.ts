/**
 * Offline Japanese dummy data for student-life surfaces (search / flea / timetable / courses).
 * Never hits production.
 */

import type { TimelinePost } from '@/src/api/timelineTypes';

export type SearchTab = 'all' | 'latest' | 'users' | 'products' | 'courses';

export type SearchAuthor = {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string;
  initial: string;
  is_operator_verified?: boolean | null;
  bio?: string;
  department?: string;
  grade?: string;
  created_at?: string;
};

export type FleaProductCard = {
  id: number;
  name: string;
  price: number;
  status: string;
  is_sold: boolean;
  is_pending: boolean;
  is_available: boolean;
  faculty: string;
  handover_campus: string;
  handover_campus_label: string;
  course_name: string;
  professor_name: string;
  created_at: string;
  created_at_label: string;
  image_url: string;
  seller: SearchAuthor;
  description?: string;
  like_count?: number;
};

export type FleaProductDetail = FleaProductCard & {
  description: string;
  like_count: number;
  user_liked: boolean;
  user_has_bookmarked: boolean;
  comments: unknown[];
  can_purchase: boolean;
  can_negotiate: boolean;
  can_review: boolean;
  can_delete: boolean;
  buyer: SearchAuthor | null;
  show_trade_link?: boolean;
  trade_chat_room_id?: number | null;
  can_contact_seller?: boolean;
  user_chat_room?: { id: number; deal_status: string } | null;
  seller_chat_rooms?: {
    id: number;
    deal_status: string;
    buyer: SearchAuthor | null;
  }[];
};

export type FleaListResponse = {
  products: FleaProductCard[];
  feed: string;
  q: string;
  faculty: string;
  campus: string;
  campus_label: string;
  order: string;
  order_label: string;
  feed_following_unauthenticated: boolean;
  user_faculty: string;
  faculty_tabs: { value: string; label: string }[];
  campus_tabs: { value: string; label: string }[];
  order_options: { value: string; label: string }[];
};

export type TimetableSlotEntry = {
  slot_key: string;
  name: string;
  room: string;
  credits: string;
  memo?: string;
  offering_id: number | null;
};

export type TimetableSlotsResponse = {
  slots: Record<string, TimetableSlotEntry>;
  is_timetable_public: boolean;
};

export type PublicTimetableSlotsResponse = {
  ok: boolean;
  owner: {
    id: number;
    display_name: string;
    is_operator_verified?: boolean | null;
  };
  is_own: boolean;
  is_timetable_public: boolean;
  read_only: boolean;
  slots: Record<string, TimetableSlotEntry>;
};

export type TimetableSlotSaveResult = {
  ok: boolean;
  deleted: boolean;
  slot_key: string;
  entry: TimetableSlotEntry;
};

export type CourseOfferingCard = {
  id: number;
  course_id: number;
  title: string;
  instructor: string;
  academic_year: number;
  semester: string;
  semester_label: string;
  day_of_week?: number;
  day_label?: string;
  period_kind?: string;
  period?: number;
  period_label?: string;
  slot_key?: string;
  meetings?: {
    id?: number;
    day_of_week: number;
    day_label: string;
    period_kind: string;
    period: number;
    period_label: string;
    slot_key: string;
  }[];
  schedule_label: string;
  school?: string;
  campus?: string;
  room?: string;
  credits?: string;
  status?: string;
  enrollment_count: number;
  review_count?: number;
  review_overall?: number | null;
  talk_recent_count?: number;
  talk_today_count?: number;
  viewer_enrollment?: string | null;
  viewer_has_review?: boolean;
};

export type CourseDiscoverResponse = {
  ok: boolean;
  enrolled: CourseOfferingCard[];
  active: CourseOfferingCard[];
  popular: CourseOfferingCard[];
  limits: { enrolled: number; active: number; popular: number };
  active_window_days: number;
};

export type CourseSearchResponse = {
  ok: boolean;
  results: CourseOfferingCard[];
};

export type CourseReviewSummary = {
  count: number;
  overall: number | null;
  difficulty: number | null;
  workload: number | null;
  attendance: number | null;
  exam: number | null;
};

export type CourseReview = {
  id: number;
  offering_id: number;
  overall_rating: number;
  difficulty_rating: number;
  workload_rating: number;
  attendance_rating: number;
  exam_rating: number;
  comment: string;
  updated_at: string;
  is_own: boolean;
};

export type CourseOfferingDetailResponse = {
  ok: boolean;
  offering: CourseOfferingCard;
  review_summary: CourseReviewSummary;
  can_review?: boolean;
};

export type CourseReviewsResponse = {
  ok: boolean;
  summary: CourseReviewSummary;
  reviews: CourseReview[];
};

export type CourseTalkMessage = {
  id: number;
  sender_id: number | null;
  sender_name: string;
  sender_initial?: string;
  avatar_url?: string;
  body: string;
  created_at: string;
  is_mine: boolean;
  is_deleted?: boolean;
  is_removed?: boolean;
  enrollment_role?: string | null;
  enrollment_label?: string | null;
  sender_is_operator_verified?: boolean | null;
  /** Client-only: optimistic send not yet reconciled. */
  _pending?: boolean;
  /** Client-only: send failed; show retry. */
  _failed?: boolean;
  /** Client-only: temp key before server id. */
  _tempKey?: string;
};

export type CourseTalkRoom = {
  id: number;
  kind: 'course' | string;
  name: string;
  offering_id: number;
  can_send: boolean;
  membership_status: string;
  latest_id: number;
  member_count: number;
};

export type CourseTalkPayload = {
  ok: boolean;
  joined: boolean;
  joined_now: boolean;
  offering: CourseOfferingCard;
  viewer_enrollment: string | null;
  room: CourseTalkRoom;
  messages: CourseTalkMessage[];
  has_more?: boolean;
  next_before?: number | null;
};

export type CourseTalkMessagesPage = {
  ok: boolean;
  messages: CourseTalkMessage[];
  latest_id?: number;
  can_send?: boolean;
  has_more?: boolean;
  next_before?: number | null;
};

export type CourseTalkSendResult = {
  ok: boolean;
  message: CourseTalkMessage;
};

export type CourseTalkDeleteResult = {
  ok: boolean;
  message: CourseTalkMessage;
};

export type CourseEnrollResult = {
  ok: boolean;
  offering: CourseOfferingCard;
  slot: TimetableSlotEntry | null;
};

export type CourseUnenrollResult = {
  ok: boolean;
  offering: CourseOfferingCard;
};

export type CourseLeaveTalkResult = {
  ok: boolean;
  left: boolean;
};

export type CourseReviewPostResult = {
  ok: boolean;
  review: CourseReview;
  summary: CourseReviewSummary;
};

export type CourseReviewInput = {
  overall_rating: number;
  difficulty_rating: number;
  workload_rating: number;
  attendance_rating: number;
  exam_rating: number;
  comment?: string;
};

export type SearchOrganization = {
  id: number;
  name: string;
  slug: string;
  avatar_url: string;
  category?: string;
  is_verified: boolean;
  created_at?: string;
};

export type SearchResultRow =
  | {
      kind: 'user';
      created_at: string;
      relevance: number;
      score: number;
      user: SearchAuthor;
    }
  | {
      kind: 'post';
      created_at: string;
      relevance: number;
      score: number;
      post: TimelinePost;
    }
  | {
      kind: 'product';
      created_at: string;
      relevance: number;
      score: number;
      product: FleaProductCard;
    }
  | {
      kind: 'offering';
      created_at: string;
      relevance: number;
      score: number;
      offering: CourseOfferingCard;
    }
  | {
      kind: 'organization';
      created_at: string;
      relevance: number;
      score: number;
      organization: SearchOrganization;
    }
  | {
      kind: 'thread';
      created_at: string;
      relevance: number;
      score: number;
      [key: string]: unknown;
    };

/** Empty-query discovery payload from `GET /api/v1/search/` (SPA parity). */
export type SearchDiscoverPayload = {
  trending: SearchResultRow[];
  faculty: {
    faculty: string;
    title: string;
    results: SearchResultRow[];
  } | null;
  communities: SearchResultRow[];
  products: FleaProductCard[];
  sponsor_ads: Array<Record<string, unknown>>;
};

export type SearchResponse = {
  ok: boolean;
  q: string;
  tab: SearchTab;
  results: SearchResultRow[];
  posts: TimelinePost[];
  threads: unknown[];
  users: SearchAuthor[];
  organizations: SearchOrganization[];
  products: FleaProductCard[];
  offerings: CourseOfferingCard[];
  post_count: number;
  thread_count: number;
  user_count: number;
  organization_count: number;
  product_count: number;
  offering_count: number;
  result_count: number;
  /** Present when `q` is empty — never invent rankings client-side. */
  discover?: SearchDiscoverPayload;
};

const MOCK_SELLER: SearchAuthor = {
  id: 42,
  username: 'sato_econ',
  display_name: '佐藤 美咲',
  avatar_url: '',
  initial: '佐',
  bio: '政経3年 / 教科書売買たまにします',
  department: '政治経済学部',
  grade: '3年',
  created_at: '2024-04-01T00:00:00+09:00',
};

export const MOCK_USERS: SearchAuthor[] = [
  MOCK_SELLER,
  {
    id: 43,
    username: 'tanaka_lit',
    display_name: '田中 健',
    avatar_url: '',
    initial: '田',
    bio: '文構2年・読書会メンバー募集中',
    department: '文化構想学部',
    grade: '2年',
    created_at: '2024-04-02T00:00:00+09:00',
  },
  {
    id: 44,
    username: 'yuki_sci',
    display_name: '鈴木 ゆき',
    avatar_url: '',
    initial: '鈴',
    bio: '先進理工 / 実験レポート交換',
    department: '先進理工学部',
    grade: '4年',
    created_at: '2023-04-01T00:00:00+09:00',
  },
];

export const MOCK_PRODUCTS: FleaProductCard[] = [
  {
    id: 501,
    name: 'ミクロ経済学の力（第3版）',
    price: 1800,
    status: 'available',
    is_sold: false,
    is_pending: false,
    is_available: true,
    faculty: '政治経済学部',
    handover_campus: 'waseda',
    handover_campus_label: '早稲田キャンパス',
    course_name: 'ミクロ経済学入門',
    professor_name: '山田 太郎',
    created_at: '2026-03-01T10:00:00+09:00',
    created_at_label: '2日前',
    image_url: '',
    seller: MOCK_SELLER,
    description:
      '書き込み少なめ。線引きは鉛筆です。キャンパス内手渡し希望。',
    like_count: 4,
  },
  {
    id: 502,
    name: '関数解析の基礎ノート（自作）',
    price: 500,
    status: 'available',
    is_sold: false,
    is_pending: false,
    is_available: true,
    faculty: '先進理工学部',
    handover_campus: 'nishi',
    handover_campus_label: '西早稲田キャンパス',
    course_name: '関数解析',
    professor_name: '高橋 誠',
    created_at: '2026-03-02T15:30:00+09:00',
    created_at_label: '1日前',
    image_url: '',
    seller: MOCK_USERS[2],
    description: '前期試験対策用のまとめノートです。PDF希望の方も相談可。',
    like_count: 12,
  },
  {
    id: 503,
    name: 'MacBook Air用 USB-C ハブ',
    price: 2500,
    status: 'pending',
    is_sold: false,
    is_pending: true,
    is_available: false,
    faculty: '文化構想学部',
    handover_campus: 'waseda',
    handover_campus_label: '早稲田キャンパス',
    course_name: '',
    professor_name: '',
    created_at: '2026-02-28T09:00:00+09:00',
    created_at_label: '4日前',
    image_url: '',
    seller: MOCK_USERS[1],
    description: 'HDMI / USB-A / SD 対応。箱あり。交渉中です。',
    like_count: 7,
  },
];

export const MOCK_OFFERINGS: CourseOfferingCard[] = [
  {
    id: 801,
    course_id: 101,
    title: 'ミクロ経済学入門',
    instructor: '山田 太郎',
    academic_year: 2026,
    semester: 'spring',
    semester_label: '春学期',
    day_of_week: 0,
    day_label: '月',
    period_kind: 'period',
    period: 2,
    period_label: '2限',
    slot_key: 'p2-d0',
    meetings: [
      {
        id: 1,
        day_of_week: 0,
        day_label: '月',
        period_kind: 'period',
        period: 2,
        period_label: '2限',
        slot_key: 'p2-d0',
      },
    ],
    schedule_label: '月2限',
    school: '政治経済学部',
    campus: '早稲田',
    room: '3号館301',
    credits: '2',
    status: 'active',
    enrollment_count: 128,
    review_count: 24,
    review_overall: 4.2,
    talk_recent_count: 18,
    talk_today_count: 3,
    viewer_enrollment: 'current',
  },
  {
    id: 802,
    course_id: 102,
    title: '線形代数A',
    instructor: '佐藤 花子',
    academic_year: 2026,
    semester: 'spring',
    semester_label: '春学期',
    day_of_week: 2,
    day_label: '水',
    period_kind: 'period',
    period: 3,
    period_label: '3限',
    slot_key: 'p3-d2',
    meetings: [
      {
        id: 2,
        day_of_week: 2,
        day_label: '水',
        period_kind: 'period',
        period: 3,
        period_label: '3限',
        slot_key: 'p3-d2',
      },
    ],
    schedule_label: '水3限',
    school: '基幹理工学部',
    campus: '西早稲田',
    room: '51号館201',
    credits: '2',
    status: 'active',
    enrollment_count: 95,
    review_count: 31,
    review_overall: 3.8,
    talk_recent_count: 42,
    talk_today_count: 8,
  },
  {
    id: 803,
    course_id: 103,
    title: 'メディア文化論',
    instructor: '伊藤 直樹',
    academic_year: 2026,
    semester: 'spring',
    semester_label: '春学期',
    day_of_week: 4,
    day_label: '金',
    period_kind: 'period',
    period: 4,
    period_label: '4限',
    slot_key: 'p4-d4',
    meetings: [
      {
        id: 3,
        day_of_week: 4,
        day_label: '金',
        period_kind: 'period',
        period: 4,
        period_label: '4限',
        slot_key: 'p4-d4',
      },
    ],
    schedule_label: '金4限',
    school: '文化構想学部',
    campus: '早稲田',
    room: '8号館B102',
    credits: '2',
    status: 'active',
    enrollment_count: 210,
    review_count: 56,
    review_overall: 4.5,
    talk_recent_count: 9,
    talk_today_count: 1,
  },
  {
    id: 804,
    course_id: 104,
    title: 'プログラミング基礎',
    instructor: '中村 恵',
    academic_year: 2026,
    semester: 'spring',
    semester_label: '春学期',
    day_of_week: 1,
    day_label: '火',
    period_kind: 'period',
    period: 1,
    period_label: '1限',
    slot_key: 'p1-d1',
    meetings: [
      {
        id: 4,
        day_of_week: 1,
        day_label: '火',
        period_kind: 'period',
        period: 1,
        period_label: '1限',
        slot_key: 'p1-d1',
      },
    ],
    schedule_label: '火1限',
    school: '創造理工学部',
    campus: '西早稲田',
    room: '60号館301',
    credits: '2',
    status: 'active',
    enrollment_count: 72,
    review_count: 15,
    review_overall: 4.0,
    talk_recent_count: 27,
    talk_today_count: 5,
  },
];

export const MOCK_POSTS: TimelinePost[] = [
  {
    id: 901,
    body: 'ミクロの課題、第3章の演習問題だれか答え合わせしませんか？',
    created_at: '2026-03-03T12:00:00+09:00',
    course_name: 'ミクロ経済学入門',
    professor_name: '山田 太郎',
    faculty: '政治経済学部',
    image_url: null,
    like_count: 6,
    comment_count: 2,
    quote_count: 0,
    view_count: 40,
    user_has_liked: false,
    user_has_bookmarked: false,
    can_delete: false,
    author: {
      id: 42,
      username: 'sato_econ',
      display_name: '佐藤 美咲',
      avatar_url: '',
      initial: '佐',
      is_operator_verified: false,
    },
  },
  {
    id: 902,
    body: '西早稲田の食堂、今日の日替わり定食が当たりでした🍜',
    created_at: '2026-03-03T08:30:00+09:00',
    course_name: '',
    professor_name: '',
    faculty: '先進理工学部',
    image_url: null,
    like_count: 21,
    comment_count: 5,
    quote_count: 1,
    view_count: 180,
    user_has_liked: true,
    user_has_bookmarked: false,
    can_delete: false,
    author: {
      id: 44,
      username: 'yuki_sci',
      display_name: '鈴木 ゆき',
      avatar_url: '',
      initial: '鈴',
      is_operator_verified: false,
    },
  },
];

export const MOCK_REVIEWS: CourseReview[] = [
  {
    id: 1,
    offering_id: 801,
    overall_rating: 4,
    difficulty_rating: 3,
    workload_rating: 3,
    attendance_rating: 4,
    exam_rating: 3,
    comment: '説明が丁寧。課題は毎週あるけど量は妥当。教科書は必須。',
    updated_at: '2026-02-20T10:00:00+09:00',
    is_own: false,
  },
  {
    id: 2,
    offering_id: 801,
    overall_rating: 5,
    difficulty_rating: 2,
    workload_rating: 2,
    attendance_rating: 5,
    exam_rating: 4,
    comment: 'スライドが分かりやすい。出席点あり。試験は過去問ベース。',
    updated_at: '2026-01-15T18:00:00+09:00',
    is_own: true,
  },
  {
    id: 3,
    offering_id: 802,
    overall_rating: 3,
    difficulty_rating: 4,
    workload_rating: 4,
    attendance_rating: 3,
    exam_rating: 4,
    comment: 'ペースが速い。TAの補講に行くと追いつけます。',
    updated_at: '2026-02-10T09:00:00+09:00',
    is_own: false,
  },
];

/** Mutable mock timetable store (slot edits persist in-session). */
let mockSlots: Record<string, TimetableSlotEntry> = {
  'p2-d0': {
    slot_key: 'p2-d0',
    name: 'ミクロ経済学入門',
    room: '3号館301',
    credits: '2',
    memo: '',
    offering_id: 801,
  },
  'p3-d2': {
    slot_key: 'p3-d2',
    name: '線形代数A',
    room: '51号館201',
    credits: '2',
    memo: '演習あり',
    offering_id: 802,
  },
  'p1-d1': {
    slot_key: 'p1-d1',
    name: 'プログラミング基礎',
    room: '60号館301',
    credits: '2',
    memo: '',
    offering_id: 804,
  },
};

let mockTimetablePublic = false;

function delay(ms = 160): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function includesQuery(haystack: string, q: string): boolean {
  return haystack.toLowerCase().includes(q.toLowerCase());
}

export async function mockSearch(
  q: string,
  tab: SearchTab = 'all'
): Promise<SearchResponse> {
  await delay();
  const { listMockOrganizationsForSearch } = await import(
    '@/src/mocks/organizations'
  );
  const query = q.trim();
  if (!query) {
    const trendingPosts = MOCK_POSTS.slice(0, 6).map((post) => ({
      kind: 'post' as const,
      created_at: post.created_at,
      relevance: 1,
      score: 1,
      post,
    }));
    const trendingProducts = MOCK_PRODUCTS.slice(0, 4).map((product) => ({
      kind: 'product' as const,
      created_at: product.created_at,
      relevance: 1,
      score: 1,
      product,
    }));
    return {
      ok: true,
      q: '',
      tab,
      results: [],
      posts: [],
      threads: [],
      users: [],
      organizations: [],
      products: [],
      offerings: [],
      post_count: 0,
      thread_count: 0,
      user_count: 0,
      organization_count: 0,
      product_count: 0,
      offering_count: 0,
      result_count: 0,
      discover: {
        trending: [...trendingPosts, ...trendingProducts].slice(0, 8),
        faculty: null,
        communities: [],
        products: MOCK_PRODUCTS.slice(0, 6),
        sponsor_ads: [],
      },
    };
  }

  const users = MOCK_USERS.filter(
    (u) =>
      includesQuery(u.display_name, query) ||
      includesQuery(u.username, query) ||
      includesQuery(u.bio || '', query) ||
      includesQuery(u.department || '', query)
  );
  const posts = MOCK_POSTS.filter(
    (p) =>
      includesQuery(p.body, query) ||
      includesQuery(p.course_name, query) ||
      includesQuery(p.faculty, query)
  );
  const products = MOCK_PRODUCTS.filter(
    (p) =>
      includesQuery(p.name, query) ||
      includesQuery(p.description || '', query) ||
      includesQuery(p.course_name, query)
  );
  const offerings = MOCK_OFFERINGS.filter(
    (o) =>
      includesQuery(o.title, query) ||
      includesQuery(o.instructor, query) ||
      includesQuery(o.school || '', query)
  );
  const organizations = listMockOrganizationsForSearch(query).map((o) => ({
    id: o.id,
    name: o.name,
    slug: o.slug,
    avatar_url: o.avatar_url,
    category: o.category,
    is_verified: o.is_verified,
    created_at: o.created_at,
  }));

  const results: SearchResultRow[] = [];
  const pushUsers = () => {
    for (const user of users) {
      results.push({
        kind: 'user',
        created_at: user.created_at || '',
        relevance: 100,
        score: 100,
        user,
      });
    }
  };
  const pushOrgs = () => {
    for (const organization of organizations) {
      results.push({
        kind: 'organization',
        created_at: organization.created_at || '',
        relevance: 95,
        score: 95,
        organization,
      });
    }
  };
  const pushPosts = () => {
    for (const post of posts) {
      results.push({
        kind: 'post',
        created_at: post.created_at,
        relevance: 90,
        score: 90,
        post,
      });
    }
  };
  const pushProducts = () => {
    for (const product of products) {
      results.push({
        kind: 'product',
        created_at: product.created_at,
        relevance: 80,
        score: 80,
        product,
      });
    }
  };
  const pushOfferings = () => {
    for (const offering of offerings) {
      results.push({
        kind: 'offering',
        created_at: '',
        relevance: 85,
        score: 85,
        offering,
      });
    }
  };

  if (tab === 'users') {
    pushUsers();
    pushOrgs();
  } else if (tab === 'products') pushProducts();
  else if (tab === 'courses') pushOfferings();
  else if (tab === 'latest') {
    pushPosts();
    pushProducts();
  } else {
    pushUsers();
    pushOrgs();
    pushPosts();
    pushProducts();
    pushOfferings();
  }

  return {
    ok: true,
    q: query,
    tab,
    results,
    posts,
    threads: [],
    users,
    organizations,
    products,
    offerings,
    post_count: posts.length,
    thread_count: 0,
    user_count: users.length,
    organization_count: organizations.length,
    product_count: products.length,
    offering_count: offerings.length,
    result_count: results.length,
  };
}

export async function mockFleaList(q = ''): Promise<FleaListResponse> {
  await delay();
  const query = q.trim();
  const products = query
    ? MOCK_PRODUCTS.filter(
        (p) =>
          includesQuery(p.name, query) ||
          includesQuery(p.description || '', query)
      )
    : MOCK_PRODUCTS;
  return {
    products,
    feed: 'all',
    q: query,
    faculty: '',
    campus: '',
    campus_label: '',
    order: '',
    order_label: 'おすすめ順',
    feed_following_unauthenticated: false,
    user_faculty: '政治経済学部',
    faculty_tabs: [
      { value: '', label: 'すべて' },
      { value: '政治経済学部', label: '政治経済学部' },
    ],
    campus_tabs: [
      { value: '', label: 'すべて' },
      { value: 'waseda', label: '早稲田キャンパス' },
    ],
    order_options: [
      { value: '', label: 'おすすめ順' },
      { value: 'newest', label: '新着順' },
    ],
  };
}

export async function mockFleaProduct(
  pk: number
): Promise<{ ok: true; product: FleaProductDetail }> {
  await delay();
  const card = MOCK_PRODUCTS.find((p) => p.id === pk);
  if (!card) {
    throw Object.assign(new Error('商品が見つかりません'), {
      status: 404,
      code: 'not_found',
    });
  }
  return {
    ok: true,
    product: {
      ...card,
      description: card.description || '説明はありません。',
      like_count: card.like_count ?? 0,
      user_liked: false,
      user_has_bookmarked: false,
      comments: [],
      can_purchase: card.is_available && card.seller?.id !== 1,
      can_negotiate: card.is_available && card.seller?.id !== 1,
      can_review: false,
      can_delete: card.seller?.id === 1 && !card.is_sold && !card.is_pending,
      buyer: null,
      show_trade_link: false,
      trade_chat_room_id: null,
      can_contact_seller: card.is_available || card.is_pending,
      user_chat_room: null,
      seller_chat_rooms: [],
    },
  };
}

export async function mockTimetableSlots(): Promise<TimetableSlotsResponse> {
  await delay();
  return {
    slots: { ...mockSlots },
    is_timetable_public: mockTimetablePublic,
  };
}

/** Mock public timetable. userPk 99 → private (mirrors Django 404 + error=private). */
export async function mockFetchUserTimetableSlots(
  userPk: number
): Promise<PublicTimetableSlotsResponse> {
  await delay(60);
  if (userPk === 99) {
    throw Object.assign(new Error('private'), {
      status: 404,
      code: 'private',
      name: 'ApiClientError',
    });
  }
  const isOwn = userPk === 1;
  const display =
    userPk === 1 ? 'デモ太郎' : `ユーザー${userPk}`;
  const slots: Record<string, TimetableSlotEntry> = {};
  for (const [key, entry] of Object.entries(mockSlots)) {
    slots[key] = {
      ...entry,
      // Other viewers never receive memo (Django include_memo=is_own).
      memo: isOwn ? entry.memo : '',
    };
  }
  return {
    ok: true,
    owner: {
      id: userPk,
      display_name: display,
      is_operator_verified: false,
    },
    is_own: isOwn,
    is_timetable_public: isOwn ? mockTimetablePublic : true,
    read_only: true,
    slots,
  };
}

export async function mockSaveTimetableSlot(input: {
  slot_key: string;
  name: string;
  room: string;
  credits?: string;
  memo?: string;
}): Promise<TimetableSlotSaveResult> {
  await delay(80);
  const name = input.name.trim();
  const room = input.room.trim();
  if (!name && !room) {
    delete mockSlots[input.slot_key];
    return {
      ok: true,
      deleted: true,
      slot_key: input.slot_key,
      entry: {
        slot_key: input.slot_key,
        name: '',
        room: '',
        credits: '',
        memo: '',
        offering_id: null,
      },
    };
  }
  const prev = mockSlots[input.slot_key];
  const entry: TimetableSlotEntry = {
    slot_key: input.slot_key,
    name,
    room,
    credits: input.credits ?? prev?.credits ?? '',
    memo: input.memo ?? prev?.memo ?? '',
    offering_id: prev?.offering_id ?? null,
  };
  mockSlots[input.slot_key] = entry;
  return { ok: true, deleted: false, slot_key: input.slot_key, entry };
}

export async function mockSetTimetableVisibility(
  isPublic?: boolean
): Promise<{
  is_timetable_public: boolean;
  isTimetablePublic: boolean;
  label: string;
}> {
  await delay(80);
  mockTimetablePublic =
    typeof isPublic === 'boolean' ? isPublic : !mockTimetablePublic;
  return {
    is_timetable_public: mockTimetablePublic,
    isTimetablePublic: mockTimetablePublic,
    label: mockTimetablePublic ? '公開中' : '非公開',
  };
}

export async function mockCoursesDiscover(): Promise<CourseDiscoverResponse> {
  await delay();
  return {
    ok: true,
    enrolled: MOCK_OFFERINGS.filter((o) => o.viewer_enrollment === 'current'),
    active: [...MOCK_OFFERINGS].sort(
      (a, b) => (b.talk_recent_count || 0) - (a.talk_recent_count || 0)
    ),
    popular: [...MOCK_OFFERINGS].sort(
      (a, b) => (b.enrollment_count || 0) - (a.enrollment_count || 0)
    ),
    limits: { enrolled: 20, active: 10, popular: 10 },
    active_window_days: 7,
  };
}

export async function mockCoursesSearch(
  q: string
): Promise<CourseSearchResponse> {
  await delay();
  const query = q.trim();
  const results = query
    ? MOCK_OFFERINGS.filter(
        (o) =>
          includesQuery(o.title, query) ||
          includesQuery(o.instructor, query) ||
          includesQuery(o.school || '', query)
      )
    : MOCK_OFFERINGS;
  return { ok: true, results };
}

function reviewSummaryFor(offeringId: number): CourseReviewSummary {
  const reviews = MOCK_REVIEWS.filter((r) => r.offering_id === offeringId);
  if (reviews.length === 0) {
    return {
      count: 0,
      overall: null,
      difficulty: null,
      workload: null,
      attendance: null,
      exam: null,
    };
  }
  const avg = (key: keyof CourseReview) => {
    const vals = reviews.map((r) => Number(r[key]));
    return Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 10) / 10;
  };
  return {
    count: reviews.length,
    overall: avg('overall_rating'),
    difficulty: avg('difficulty_rating'),
    workload: avg('workload_rating'),
    attendance: avg('attendance_rating'),
    exam: avg('exam_rating'),
  };
}

function requireOffering(offeringId: number): CourseOfferingCard {
  const offering = MOCK_OFFERINGS.find((o) => o.id === offeringId);
  if (!offering) {
    throw Object.assign(new Error('授業が見つかりません'), {
      status: 404,
      code: 'not_found',
    });
  }
  return offering;
}

export async function mockCourseOfferingDetail(
  offeringId: number
): Promise<CourseOfferingDetailResponse> {
  await delay();
  const offering = requireOffering(offeringId);
  const enrolled =
    offering.viewer_enrollment === 'current' ||
    offering.viewer_enrollment === 'past';
  return {
    ok: true,
    offering: { ...offering },
    review_summary: reviewSummaryFor(offeringId),
    can_review: enrolled,
  };
}

export async function mockCourseReviews(
  offeringId: number
): Promise<CourseReviewsResponse> {
  await delay();
  requireOffering(offeringId);
  return {
    ok: true,
    summary: reviewSummaryFor(offeringId),
    reviews: MOCK_REVIEWS.filter((r) => r.offering_id === offeringId).map(
      (r) => ({ ...r })
    ),
  };
}

export async function mockEnrollCourseOffering(
  offeringId: number,
  input: { slot_key?: string; add_meeting?: boolean } = {}
): Promise<CourseEnrollResult> {
  await delay(90);
  const offering = requireOffering(offeringId);
  const wasEnrolled = offering.viewer_enrollment === 'current';
  if (!wasEnrolled) {
    offering.viewer_enrollment = 'current';
    offering.enrollment_count = (offering.enrollment_count || 0) + 1;
  }
  const slotKey =
    (input.slot_key || '').trim() ||
    offering.slot_key ||
    offering.meetings?.[0]?.slot_key ||
    null;
  let slot: TimetableSlotEntry | null = null;
  if (slotKey) {
    slot = {
      slot_key: slotKey,
      name: offering.title,
      room: offering.room || '',
      credits: offering.credits || '',
      memo: '',
      offering_id: offering.id,
    };
    mockSlots[slotKey] = slot;
  } else if (input.add_meeting) {
    // No meeting slot — enroll still succeeds without timetable write.
    slot = null;
  }
  return { ok: true, offering: { ...offering }, slot };
}

export async function mockUnenrollCourseOffering(
  offeringId: number
): Promise<CourseUnenrollResult> {
  await delay(90);
  const offering = requireOffering(offeringId);
  if (offering.viewer_enrollment === 'current') {
    offering.viewer_enrollment = null;
    offering.enrollment_count = Math.max(0, (offering.enrollment_count || 1) - 1);
  }
  for (const [key, entry] of Object.entries(mockSlots)) {
    if (entry.offering_id === offeringId) {
      delete mockSlots[key];
    }
  }
  return { ok: true, offering: { ...offering } };
}

type TalkStore = {
  room: CourseTalkRoom;
  messages: CourseTalkMessage[];
  member: boolean;
};

const talkStores = new Map<number, TalkStore>();
let nextTalkMessageId = 9100;

function talkRoomIdFor(offeringId: number): number {
  return 9000 + offeringId;
}

function seedTalk(offeringId: number): TalkStore {
  const roomId = talkRoomIdFor(offeringId);
  let store = talkStores.get(roomId);
  if (store) return store;
  const offering = requireOffering(offeringId);
  const seed: CourseTalkMessage[] = [
    {
      id: nextTalkMessageId++,
      sender_id: 42,
      sender_name: '佐藤 美咲',
      sender_initial: '佐',
      avatar_url: '',
      body: '来週のレポート、どこまで進んでますか？',
      created_at: new Date(Date.now() - 3_600_000).toISOString(),
      is_mine: false,
      enrollment_role: 'current',
      enrollment_label: '履修中',
    },
    {
      id: nextTalkMessageId++,
      sender_id: 44,
      sender_name: '鈴木 ゆき',
      sender_initial: '鈴',
      avatar_url: '',
      body: '第3章まで終わったよ。スライドの図が分かりやすい！',
      created_at: new Date(Date.now() - 1_800_000).toISOString(),
      is_mine: false,
      enrollment_role: 'current',
      enrollment_label: '履修中',
    },
  ];
  store = {
    room: {
      id: roomId,
      kind: 'course',
      name: `${offering.title}｜${offering.instructor}｜${offering.schedule_label}`,
      offering_id: offeringId,
      can_send: true,
      membership_status: 'member',
      latest_id: seed.at(-1)?.id ?? 0,
      member_count: 12,
    },
    messages: seed,
    member: true,
  };
  talkStores.set(roomId, store);
  return store;
}

function talkPage(
  store: TalkStore,
  before?: number
): { messages: CourseTalkMessage[]; has_more: boolean; next_before: number | null } {
  const PAGE = 20;
  const pool =
    before != null && before > 0
      ? store.messages.filter((m) => m.id < before)
      : store.messages;
  const slice = pool.slice(-PAGE);
  const hasMore = pool.length > PAGE;
  return {
    messages: slice.map((m) => ({ ...m })),
    has_more: hasMore,
    next_before: hasMore ? slice[0]?.id ?? null : null,
  };
}

export async function mockOpenCourseTalk(
  offeringId: number
): Promise<CourseTalkPayload> {
  await delay(80);
  const offering = requireOffering(offeringId);
  const store = seedTalk(offeringId);
  store.member = true;
  store.room.can_send = true;
  store.room.membership_status = 'member';
  const page = talkPage(store);
  return {
    ok: true,
    joined: true,
    joined_now: false,
    offering: { ...offering },
    viewer_enrollment: offering.viewer_enrollment ?? null,
    room: { ...store.room, latest_id: store.messages.at(-1)?.id ?? 0 },
    messages: page.messages,
    has_more: page.has_more,
    next_before: page.next_before,
  };
}

export async function mockLeaveCourseTalk(
  offeringId: number
): Promise<CourseLeaveTalkResult> {
  await delay(60);
  requireOffering(offeringId);
  const store = talkStores.get(talkRoomIdFor(offeringId));
  if (!store || !store.member) {
    return { ok: true, left: false };
  }
  store.member = false;
  store.room.can_send = false;
  store.room.membership_status = 'left';
  return { ok: true, left: true };
}

export async function mockCourseTalkMessages(
  roomId: number,
  opts?: { before?: number }
): Promise<CourseTalkMessagesPage> {
  await delay(50);
  const store = talkStores.get(roomId);
  if (!store || !store.member) {
    throw Object.assign(new Error('forbidden'), {
      status: 403,
      code: 'forbidden',
    });
  }
  const page = talkPage(store, opts?.before);
  return {
    ok: true,
    messages: page.messages,
    latest_id: store.messages.at(-1)?.id ?? 0,
    can_send: store.room.can_send,
    has_more: page.has_more,
    next_before: page.next_before,
  };
}

export async function mockSendCourseTalkMessage(
  roomId: number,
  body: string
): Promise<CourseTalkSendResult> {
  await delay(70);
  const store = talkStores.get(roomId);
  if (!store || !store.member) {
    throw Object.assign(new Error('forbidden'), {
      status: 403,
      code: 'forbidden',
    });
  }
  const trimmed = body.trim();
  if (!trimmed) {
    throw Object.assign(new Error('empty_body'), {
      status: 400,
      code: 'empty_body',
    });
  }
  const offering = MOCK_OFFERINGS.find((o) => o.id === store.room.offering_id);
  const role = offering?.viewer_enrollment ?? null;
  const message: CourseTalkMessage = {
    id: nextTalkMessageId++,
    sender_id: 1,
    sender_name: 'デモ太郎',
    sender_initial: 'デ',
    avatar_url: '',
    body: trimmed,
    created_at: new Date().toISOString(),
    is_mine: true,
    enrollment_role: role,
    enrollment_label:
      role === 'current' ? '履修中' : role === 'past' ? '履修済み' : null,
  };
  store.messages.push(message);
  store.room.latest_id = message.id;
  return { ok: true, message };
}

export async function mockDeleteCourseTalkMessage(
  roomId: number,
  messageId: number
): Promise<CourseTalkDeleteResult> {
  await delay(60);
  const store = talkStores.get(roomId);
  if (!store || !store.member) {
    throw Object.assign(new Error('forbidden'), {
      status: 403,
      code: 'forbidden',
    });
  }
  const msg = store.messages.find((m) => m.id === messageId);
  if (!msg) {
    throw Object.assign(new Error('not_found'), {
      status: 404,
      code: 'not_found',
    });
  }
  if (!msg.is_mine) {
    throw Object.assign(new Error('forbidden'), {
      status: 403,
      code: 'forbidden',
    });
  }
  if (msg.is_deleted) {
    return { ok: true, message: { ...msg, body: '', is_deleted: true } };
  }
  msg.is_deleted = true;
  msg.body = '';
  return { ok: true, message: { ...msg } };
}

export async function mockPostCourseReview(
  offeringId: number,
  input: CourseReviewInput
): Promise<CourseReviewPostResult> {
  await delay(100);
  const offering = requireOffering(offeringId);
  if (
    offering.viewer_enrollment !== 'current' &&
    offering.viewer_enrollment !== 'past'
  ) {
    throw Object.assign(new Error('enrollment_required'), {
      status: 403,
      code: 'enrollment_required',
    });
  }
  const clamp = (n: number) => Math.min(5, Math.max(1, Math.round(n) || 1));
  const existing = MOCK_REVIEWS.find(
    (r) => r.offering_id === offeringId && r.is_own
  );
  const review: CourseReview = {
    id: existing?.id ?? MOCK_REVIEWS.length + 1,
    offering_id: offeringId,
    overall_rating: clamp(input.overall_rating),
    difficulty_rating: clamp(input.difficulty_rating),
    workload_rating: clamp(input.workload_rating),
    attendance_rating: clamp(input.attendance_rating),
    exam_rating: clamp(input.exam_rating),
    comment: (input.comment || '').trim(),
    updated_at: new Date().toISOString(),
    is_own: true,
  };
  if (existing) {
    Object.assign(existing, review);
  } else {
    MOCK_REVIEWS.unshift(review);
  }
  offering.viewer_has_review = true;
  return {
    ok: true,
    review: { ...review },
    summary: reviewSummaryFor(offeringId),
  };
}

/** Test helper — reset mutable timetable state. */
export function resetMockTimetable(): void {
  mockSlots = {
    'p2-d0': {
      slot_key: 'p2-d0',
      name: 'ミクロ経済学入門',
      room: '3号館301',
      credits: '2',
      memo: '',
      offering_id: 801,
    },
    'p3-d2': {
      slot_key: 'p3-d2',
      name: '線形代数A',
      room: '51号館201',
      credits: '2',
      memo: '演習あり',
      offering_id: 802,
    },
    'p1-d1': {
      slot_key: 'p1-d1',
      name: 'プログラミング基礎',
      room: '60号館301',
      credits: '2',
      memo: '',
      offering_id: 804,
    },
  };
  mockTimetablePublic = false;
  talkStores.clear();
  nextTalkMessageId = 9100;
}
