/**
 * Capacitor SPA paths (`/app/...`) → Expo Router hrefs.
 * Production Universal Links stay on Capacitor until RN cutover.
 * Dev scheme today: wasewase-dev://…
 */

export type DeepLinkResolve = {
  href: string;
  matched: boolean;
};

const TAB_MAP: Record<string, string> = {
  '': '/(tabs)',
  '/': '/(tabs)',
  '/search': '/(tabs)/discover',
  '/timetable': '/(tabs)/timetable',
  '/courses': '/(tabs)/courses',
  '/flea': '/(tabs)/flea',
};

/**
 * Strip scheme / host and normalize to a path starting with `/`.
 */
export function normalizeIncomingPath(raw: string): string {
  let path = String(raw || '').trim();
  if (!path) return '/';

  // wasewase-dev://… or https://…
  path = path.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');

  // Scheme left "app/posts/1" (no leading slash) — Capacitor prefix, not a host.
  if (path === 'app' || path.startsWith('app/')) {
    path = `/${path}`;
  }

  if (!path.startsWith('/')) {
    const first = path.split('/')[0] || '';
    // host/path (e.g. wasewase.com/app/posts/1) — host has a dot.
    if (first.includes('.') && path.includes('/')) {
      path = path.slice(path.indexOf('/'));
    } else {
      path = `/${path}`;
    }
  }

  return path.replace(/\/{2,}/g, '/');
}

/**
 * Map Capacitor `/app/...` (and already-RN paths) to Expo Router hrefs.
 */
export function resolveDeepLink(raw: string): DeepLinkResolve {
  let path = normalizeIncomingPath(raw);

  if (path === '/app' || path.startsWith('/app/')) {
    path = path === '/app' ? '/' : path.slice('/app'.length) || '/';
  }

  if (path in TAB_MAP) {
    return { href: TAB_MAP[path], matched: true };
  }

  const passthrough = [
    /^\/posts\/[^/]+$/,
    /^\/users\/[^/]+$/,
    /^\/dm(\/.*)?$/,
    /^\/notifications$/,
    /^\/settings(\/.*)?$/,
    /^\/organizations(\/.*)?$/,
    /^\/flea(\/.*)?$/,
    /^\/courses(\/.*)?$/,
    /^\/timetable\/user\/[^/]+$/,
    /^\/compose$/,
    /^\/login$/,
  ];
  if (passthrough.some((re) => re.test(path))) {
    return { href: path, matched: true };
  }

  return { href: '/(tabs)', matched: false };
}
