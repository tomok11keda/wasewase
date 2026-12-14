import type { ExpoConfig, ConfigContext } from 'expo/config';

/**
 * Dynamic Expo config — release variants:
 *   development → Bundle ID com.wasewase.app.rn ("わせわせ Dev")
 *   production  → Bundle ID com.wasewase.app ("わせわせ", live App Store update)
 *
 * Production is selected only when EAS_BUILD_PROFILE or WASE_RELEASE_VARIANT is
 * "production". Local .env.local cannot flip the store Bundle ID via CHANNEL alone.
 *
 * Push / FCM:
 *   - expo-notifications + @react-native-firebase/messaging
 *   - Google Services files must match the variant Bundle ID (fail-fast)
 *   - Tokens POST to existing `/api/push-token/` (FCM-only)
 */

// CJS helpers — Expo loads app.config without needing @types/node.
/* eslint-disable @typescript-eslint/no-require-imports */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const releaseVariant = require('./config/releaseVariant.cjs') as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const firebasePresent = require('./config/firebase/present.cjs') as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { assertFirebaseMatchesBundle } = require('./config/firebase/firebaseBundleMatch.cjs') as any;
/* eslint-enable @typescript-eslint/no-require-imports */

const variant = releaseVariant.resolveReleaseVariant(process.env);
const isProduction = variant === 'production';
const bundleIdentifier = releaseVariant.bundleIdForVariant(variant);

const hasIosGoogleServices = Boolean(firebasePresent.ios);
const hasAndroidGoogleServices = Boolean(firebasePresent.android);
const iosGoogleServicesFile =
  firebasePresent.resolveIosPath?.() ||
  (isProduction
    ? './config/firebase/production/GoogleService-Info.plist'
    : './config/firebase/GoogleService-Info.plist');
const androidGoogleServicesFile =
  firebasePresent.resolveAndroidPath?.() ||
  (isProduction
    ? './config/firebase/production/google-services.json'
    : './config/firebase/google-services.json');

// Fail before native build when Firebase Bundle ID disagrees with the variant.
// Development: optional files (CI without secrets). Production: iOS plist required.
assertFirebaseMatchesBundle({
  iosPath: firebasePresent.absoluteIosPath?.() ?? null,
  androidPath: firebasePresent.absoluteAndroidPath?.() ?? null,
  expectedBundleId: bundleIdentifier,
  requirePresent: isProduction,
});

export default ({ config }: ConfigContext): ExpoConfig => {
  let apiBase: string;
  let allowLive: boolean;
  let useMock: boolean;

  if (isProduction) {
    // Never honor EXPO_PUBLIC_API_BASE_URL / .env.local for store builds.
    apiBase = releaseVariant.assertProductionApiBase(
      releaseVariant.productionApiBaseFromEnv(process.env)
    );
    allowLive = true;
    useMock = false;
  } else {
    apiBase =
      process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || 'http://127.0.0.1:8000';
    allowLive = ['1', 'true', 'yes', 'on'].includes(
      String(process.env.EXPO_PUBLIC_ALLOW_LIVE_NETWORK || '').toLowerCase()
    );
    useMock = !['0', 'false', 'no', 'off'].includes(
      String(process.env.EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK ?? 'true').toLowerCase()
    );
  }

  const easProjectId =
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim() ||
    '3367bca4-a9ea-4131-8598-6a92bc6d2b62';

  const iosInfoPlist: Record<string, unknown> = {
    ITSAppUsesNonExemptEncryption: false,
    UIBackgroundModes: ['remote-notification', 'fetch'],
  };
  if (!isProduction) {
    iosInfoPlist.NSLocalNetworkUsageDescription =
      'わせわせ開発ビルドが、同じWi-Fi上のローカル Django サーバに接続します。';
    iosInfoPlist.NSAppTransportSecurity = {
      NSAllowsArbitraryLoads: false,
      NSAllowsLocalNetworking: true,
    };
  } else {
    iosInfoPlist.NSAppTransportSecurity = {
      NSAllowsArbitraryLoads: false,
    };
  }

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
    ...(isProduction ? [] : (['expo-dev-client'] as const)),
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
    name: releaseVariant.appNameForVariant(variant),
    slug: 'wasewase',
    version: '2.0.0',
    orientation: 'portrait',
    icon: './assets/images/icon.png',
    scheme: releaseVariant.schemeForVariant(variant),
    userInterfaceStyle: 'light',
    ios: {
      supportsTablet: true,
      bundleIdentifier,
      // Cap live is MARKETING 1.0.2 / build 36 — store RN update must be newer.
      buildNumber: process.env.EAS_BUILD_NUMBER || (isProduction ? '37' : '1'),
      infoPlist: iosInfoPlist,
      entitlements: {
        'aps-environment': isProduction ? 'production' : 'development',
      },
      ...(hasIosGoogleServices || isProduction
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
      package: bundleIdentifier,
      versionCode: isProduction ? 37 : 1,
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
      isDevChannel: !isProduction,
      releaseVariant: variant,
      bundleIdentifier,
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
