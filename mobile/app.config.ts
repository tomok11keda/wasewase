import type { ExpoConfig, ConfigContext } from 'expo/config';

/**
 * Dynamic Expo config for WaseWase 2.0 development builds.
 *
 * Bundle ID: com.wasewase.app.rn ONLY.
 * Production App Store Capacitor app (com.wasewase.app) is NEVER used here.
 *
 * Push / FCM:
 *   - expo-notifications: permission, presentation, tap routing
 *   - @react-native-firebase/messaging: FCM registration token (iOS+Android)
 *     when GoogleService-Info.plist / google-services.json are present under
 *     mobile/config/firebase/ (see docs/RN_PUSH.md). Without those files,
 *     plugins still install; googleServicesFile is omitted so CI stays green.
 *   - Tokens POST to existing `/api/push-token/` (FCM-only; Capacitor unchanged)
 */

// CJS helper avoids needing @types/node in app.config.ts for Expo's loader.
// Local files (via .easignore) or EAS file env vars both count as "present".
// eslint-disable-next-line @typescript-eslint/no-require-imports
const firebasePresent = require('./config/firebase/present.cjs') as {
  ios: boolean;
  android: boolean;
  resolveIosPath: () => string | null;
  resolveAndroidPath: () => string | null;
};
const hasIosGoogleServices = Boolean(firebasePresent.ios);
const hasAndroidGoogleServices = Boolean(firebasePresent.android);
const iosGoogleServicesFile =
  firebasePresent.resolveIosPath?.() ||
  './config/firebase/GoogleService-Info.plist';
const androidGoogleServicesFile =
  firebasePresent.resolveAndroidPath?.() ||
  './config/firebase/google-services.json';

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

  const easProjectId =
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim() ||
    '3367bca4-a9ea-4131-8598-6a92bc6d2b62';

  const iosInfoPlist: Record<string, unknown> = {
    NSLocalNetworkUsageDescription:
      'わせわせ開発ビルドが、同じWi-Fi上のローカル Django サーバに接続します。',
    NSAppTransportSecurity: {
      NSAllowsArbitraryLoads: false,
      NSAllowsLocalNetworking: true,
    },
    ITSAppUsesNonExemptEncryption: false,
    UIBackgroundModes: ['remote-notification', 'fetch'],
  };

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
    [
      'expo-notifications',
      {
        color: '#891E2B',
        defaultChannel: 'default',
        enableBackgroundRemoteNotifications: true,
      },
    ],
    // RNFirebase v27 + Expo 58: SPM requires dynamic frameworks.
    [
      'expo-build-properties',
      {
        ios: {
          useFrameworks: 'dynamic',
        },
      },
    ],
    '@react-native-firebase/app',
    '@react-native-firebase/messaging',
  ];

  return {
    ...config,
    name: 'わせわせ Dev',
    slug: 'wasewase',
    version: '2.0.0',
    orientation: 'portrait',
    icon: './assets/images/icon.png',
    scheme: 'wasewase-dev',
    userInterfaceStyle: 'light',
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'com.wasewase.app.rn',
      infoPlist: iosInfoPlist,
      entitlements: {
        // Development Builds use sandbox APNs; Xcode/EAS flips for release archives.
        'aps-environment': 'development',
      },
      ...(hasIosGoogleServices
        ? { googleServicesFile: iosGoogleServicesFile }
        : {}),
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
      ...(hasAndroidGoogleServices
        ? { googleServicesFile: androidGoogleServicesFile }
        : {}),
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
      firebaseConfigPresent: {
        ios: hasIosGoogleServices,
        android: hasAndroidGoogleServices,
      },
      eas: {
        projectId: easProjectId,
      },
    },
    updates: {
      enabled: false,
    },
    runtimeVersion: {
      policy: 'appVersion',
    },
  };
};
