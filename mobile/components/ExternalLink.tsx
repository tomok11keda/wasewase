import { Link, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import type { ComponentProps } from 'react';
import { Platform } from 'react-native';

type Props = Omit<ComponentProps<typeof Link>, 'href'> & {
  /** Must be an Expo Router `Href` (external URLs use `https:…` ExternalPathString). */
  href: Href;
};

function hrefToUrlString(href: Href): string {
  if (typeof href === 'string') return href;
  const path = href.pathname;
  if (!href.params) return path;
  const qs = Object.entries(href.params)
    .filter(([, v]) => v != null)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return qs ? `${path}?${qs}` : path;
}

export function ExternalLink(props: Props) {
  return (
    <Link
      target="_blank"
      {...props}
      href={props.href}
      onPress={(e) => {
        if (Platform.OS !== 'web') {
          // Prevent the default behavior of linking to the default browser on native.
          e.preventDefault();
          // Open the link in an in-app browser.
          void WebBrowser.openBrowserAsync(hrefToUrlString(props.href));
        }
      }}
    />
  );
}
