import { resolveDeepLink } from '@/src/navigation/deepLinks';

/**
 * Remap OS / Universal / custom-scheme URLs into Expo Router paths.
 * Capacitor production links keep `/app/...`; RN Dev uses wasewase-dev.
 */
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string {
  return resolveDeepLink(path).href;
}
