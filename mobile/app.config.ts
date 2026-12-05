import type { ExpoConfig, ConfigContext } from 'expo/config';

/**
 * Dynamic Expo config for WaseWase 2.0 development builds.
 *
 * Bundle ID: com.wasewase.app.rn ONLY.
 * Production App Store Capacitor app (com.wasewase.app) is NEVER used here.
 *
 * API base URL:
 *   Set EXPO_PUBLIC_API_BASE_URL to the Mac LAN Django URL
 *   (e.g. http://192.168.x.x:8000). Default is loopback (simulator only).
 *   Production hosts are refused by the client allowlist unless an explicit
 *   cutover lands — do not point Dev Client at wasewase.onrender.com.
 *
 * Deep links:
 *   Custom scheme: wasewase-dev (installed today).
 *   Associated Domains / Universal Links (applinks:wasewase.com etc.): FUTURE —
 *   not configured in this prep; Capacitor owns production deep links until
 *   the RN cutover.
 *
 * Push notifications:
 *   expo-notifications is NOT a dependency yet. Permission strings / APNs
 *   entitlement for the .rn bundle are a documented gap until push is
 *   planned for the Dev Client. Do not add heavy native deps in this phase.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const apiBase =
    process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || 'http://127.0.0.1:8000';
  const allowLive = ['1', 'true', 'yes', 'on'].includes(
    String(process.env.EXPO_PUBLIC_ALLOW_LIVE_NETWORK || '').toLowerCase()
  );
  const useMock = !['0', 'false', 'no', 'off'].includes(
    String(process.env.EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK ?? 'true').toLowerCase()
  );
  const isDevChannel =
    process.env.EAS_BUILD_PROFILE !== 'production' &&
    process.env.EXPO_PUBLIC_CHANNEL !== 'production';

  // Local HTTP to Django is only for custom development builds (.rn).
  // Expo Go ignores custom ATS/bundle ID; do not enable NSAllowsArbitraryLoads.
  const iosInfoPlist: Record<string, unknown> = {
    NSLocalNetworkUsageDescription:
      'わせわせ開発ビルドが、同じWi-Fi上のローカル Django サーバに接続します。',
    NSAppTransportSecurity: {
      NSAllowsArbitraryLoads: false,
      NSAllowsLocalNetworking: true,
    },
  };

  // expo-dev-client is for custom native builds. Expo Go preview uses
  // `npx expo start --go` / `npm run start:go` and does not need the plugin
  // active in that session — keep the plugin for EAS development profiles.
  //
  // Present plugins: SecureStore, Image Picker, Splash, Router, Dev Client.
  // Missing (gap): expo-notifications — not in package.json; add only when
  // push for .rn is scheduled.
  const plugins: ExpoConfig['plugins'] = [
    'expo-router',
    [
      'expo-splash-screen',
      {
        image: './assets/images/splash-icon.png',
        resizeMode: 'contain',
        backgroundColor: '#891E2B',
      },
    ],
    'expo-secure-store',
    'expo-dev-client',
    [
      'expo-image-picker',
      {
        photosPermission:
          'わせわせが投稿用の写真をライブラリから選べるようにします。',
      },
    ],
  ];

  return {
    ...config,
    name: 'わせわせ Dev',
    slug: 'wasewase',
    version: '2.0.0-dev',
    orientation: 'portrait',
    icon: './assets/images/icon.png',
    scheme: 'wasewase-dev',
    userInterfaceStyle: 'light',
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'com.wasewase.app.rn',
      infoPlist: iosInfoPlist,
      // associatedDomains: FUTURE — Universal Links cutover is separate from
      // this Development Build prep. Scheme wasewase-dev is enough for now.
    },
    android: {
      adaptiveIcon: {
        backgroundColor: '#E6F4FE',
        foregroundImage: './assets/images/android-icon-foreground.png',
        backgroundImage: './assets/images/android-icon-background.png',
        monochromeImage: './assets/images/android-icon-monochrome.png',
      },
      predictiveBackGestureEnabled: false,
      package: 'com.wasewase.app.rn',
    },
    web: {
      bundler: 'metro',
      output: 'server',
      favicon: './assets/images/favicon.png',
    },
    plugins,
    experiments: {
      typedRoutes: true,
    },
    extra: {
      apiBaseUrl: apiBase,
      allowLiveNetwork: allowLive,
      useNativeAuthMock: useMock,
      isDevChannel,
      eas: {
        projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID || undefined,
      },
    },
    updates: {
      // Channels planned; do not publish OTA from this prep PR.
      // Never push OTA to the production channel from Dev Client work.
      url: undefined,
    },
    runtimeVersion: {
      policy: 'appVersion',
    },
  };
};
