/**
 * Expo Router search params may be `string | string[]`.
 * Always normalize before Number() / navigation.
 */
export function routeParam(
  value: string | string[] | undefined | null
): string {
  if (value == null) return '';
  return Array.isArray(value) ? String(value[0] ?? '') : String(value);
}

export function routeParamId(
  value: string | string[] | undefined | null
): number {
  const n = Number(routeParam(value));
  return Number.isFinite(n) ? n : NaN;
}
