import { ScrollViewStyleReset } from 'expo-router/html';
import type { ReactNode } from 'react';

import { brand } from '@/constants/theme';

/**
 * Web-only root HTML. Keep light brand canvas — dark OS preference previously
 * forced #000 body while RN stayed light (`userInterfaceStyle: 'light'`),
 * which made Expo web look broken vs native.
 */
export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <meta name="color-scheme" content="light" />
        <meta name="theme-color" content={brand.wine} />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: webShellCss }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

const webShellCss = `
html, body, #root {
  height: 100%;
  margin: 0;
  padding: 0;
}
body {
  background-color: ${brand.canvas};
  color: ${brand.ink};
  font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP",
    "Segoe UI", sans-serif;
  overscroll-behavior: none;
}
#root {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}
/* Constrain ultra-wide desktop so the app shell reads as a phone column. */
@media (min-width: 900px) {
  body {
    background: linear-gradient(180deg, ${brand.wineSoft}, ${brand.canvas} 40%);
  }
  #root {
    max-width: 430px;
    margin: 0 auto;
    box-shadow: 0 0 0 1px ${brand.border};
    background-color: ${brand.canvas};
  }
}
`;
