/**
 * WaseWase 2.0 design tokens (mobile).
 * Brand wine aligns with the existing SPA shell; keep light-first for MVP scaffold.
 */

export const brand = {
  wine: '#891E2B',
  wineDark: '#6E1622',
  wineSoft: 'rgba(137, 30, 43, 0.08)',
  ink: '#0F1419',
  muted: '#536471',
  border: 'rgba(15, 20, 25, 0.12)',
  canvas: '#F7F8F9',
  surface: '#FFFFFF',
  success: '#0A7A3E',
  warning: '#B36B00',
  danger: '#B42318',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const typography = {
  title: { fontSize: 22, fontWeight: '700' as const, lineHeight: 28 },
  section: { fontSize: 17, fontWeight: '700' as const, lineHeight: 22 },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 22 },
  meta: { fontSize: 12, fontWeight: '500' as const, lineHeight: 16 },
  badge: { fontSize: 11, fontWeight: '700' as const, lineHeight: 14 },
} as const;

/** Feature flags for scaffolded surfaces (no business rollout yet). */
export const featureFlags = {
  /**
   * Coupons are NOT a student bottom tab for the first RN release.
   * Production parity tabs: ホーム / 見つける / 時間割 / 授業 / フリマ.
   * Future IA may move flea into Discover and promote coupons to a tab —
   * until then keep this false and do not register a coupons tab.
   */
  couponsEnabled: false,
} as const;

const Colors = {
  light: {
    text: brand.ink,
    background: brand.canvas,
    surface: brand.surface,
    tint: brand.wine,
    tabIconDefault: '#9AA3AB',
    tabIconSelected: brand.wine,
    border: brand.border,
    muted: brand.muted,
  },
  dark: {
    text: '#F5F7F8',
    background: '#0B0D0F',
    surface: '#161A1E',
    tint: '#E8A0AA',
    tabIconDefault: '#6B7280',
    tabIconSelected: '#E8A0AA',
    border: 'rgba(255,255,255,0.12)',
    muted: '#9CA3AF',
  },
};

export default Colors;
