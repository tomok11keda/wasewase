/**
 * Central TanStack Query keys — user-scoped to isolate cache on account switch.
 */

export const queryKeys = {
  homeTimeline: (userId: number | null, feed: string = 'all') =>
    ['home-timeline', feed, userId] as const,
  postDetail: (postId: number, userId: number | null) =>
    ['timeline-post', postId, userId] as const,
  profile: (profileId: number, userId: number | null) =>
    ['profile', profileId, userId] as const,
  profilePosts: (profileId: number, userId: number | null) =>
    ['profile-posts', profileId, userId] as const,
  meProfile: (userId: number | null) => ['me-profile', userId] as const,
  search: (userId: number | null, q: string, tab: string) =>
    ['search', q, tab, userId] as const,
  fleaList: (userId: number | null, q: string = '') =>
    ['flea-list', q, userId] as const,
  fleaProduct: (productId: number, userId: number | null) =>
    ['flea-product', productId, userId] as const,
  fleaTradeRoom: (roomId: number, userId: number | null) =>
    ['flea-trade-room', roomId, userId] as const,
  fleaTradeMessages: (roomId: number, userId: number | null) =>
    ['flea-trade-messages', roomId, userId] as const,
  fleaTradeInbox: (userId: number | null) =>
    ['flea-trade-inbox', userId] as const,
  timetableSlots: (userId: number | null) =>
    ['timetable-slots', userId] as const,
  /** Other-user (or self via public endpoint) timetable slots. */
  timetableUserSlots: (ownerId: number, viewerId: number | null) =>
    ['timetable-user-slots', ownerId, viewerId] as const,
  calendarMonth: (userId: number | null, year: number, month: number) =>
    ['calendar-month', year, month, userId] as const,
  coursesDiscover: (userId: number | null) =>
    ['courses-discover', userId] as const,
  coursesSearch: (userId: number | null, q: string) =>
    ['courses-search', q, userId] as const,
  courseOffering: (offeringId: number, userId: number | null) =>
    ['course-offering', offeringId, userId] as const,
  courseReviews: (offeringId: number, userId: number | null) =>
    ['course-reviews', offeringId, userId] as const,
  courseTalk: (roomId: number, userId: number | null) =>
    ['course-talk', roomId, userId] as const,
  dmInbox: (userId: number | null, tab: string) =>
    ['dm-inbox', tab, userId] as const,
  dmRoom: (roomId: number, userId: number | null) =>
    ['dm-room', roomId, userId] as const,
  dmGroupRoom: (roomId: number, userId: number | null) =>
    ['dm-group-room', roomId, userId] as const,
  dmGroupMessages: (roomId: number, userId: number | null) =>
    ['dm-group-messages', roomId, userId] as const,
  dmGroupCandidates: (userId: number | null, q: string = '') =>
    ['dm-group-candidates', q, userId] as const,
  dmMessageRequests: (userId: number | null) =>
    ['dm-message-requests', userId] as const,
  notifications: (userId: number | null) =>
    ['notifications', userId] as const,
  notifUnread: (userId: number | null) =>
    ['notif-unread', userId] as const,
  meOrganizations: (userId: number | null) =>
    ['me-organizations', userId] as const,
  organization: (slug: string, userId: number | null) =>
    ['organization', slug, userId] as const,
  organizationPosts: (slug: string, userId: number | null) =>
    ['organization-posts', slug, userId] as const,
  organizationEvents: (slug: string, userId: number | null) =>
    ['organization-events', slug, userId] as const,
  organizationChat: (roomId: number, userId: number | null) =>
    ['organization-chat', roomId, userId] as const,
  profileBookmarks: (profileId: number, userId: number | null) =>
    ['profile-bookmarks', profileId, userId] as const,
  fleaExhibitMeta: () => ['flea-exhibit-meta'] as const,
};
