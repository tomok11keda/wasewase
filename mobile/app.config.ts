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
 *   expo-notifications is installed for permission + listeners + tap routing.
 *   Device tokens POST to existing `/api/push-token/` (FCM-only; same as Cap).
 *   iOS FCM tokens require Firebase native config for `.rn` (see docs/RN_PUSH.md).
 *   Rebuild Development Build after changing this plugin — EAS submit is human-only.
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

  // EAS project for the RN Dev Client (com.wasewase.app.rn). Not the Capacitor app.
  // Hardcoded so dynamic app.config.ts still resolves without EAS auto-patching app.json.
  const easProjectId =
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim() ||
    '3367bca4-a9ea-4131-8598-6a92bc6d2b62';

  // Local HTTP to Django is only for custom development builds (.rn).
  // Expo Go ignores custom ATS/bundle ID; do not enable NSAllowsArbitraryLoads.
  const iosInfoPlist: Record<string, unknown> = {
    NSLocalNetworkUsageDescription:
      'わせわせ開発ビルドが、同じWi-Fi上のローカル Django サーバに接続します。',
    NSAppTransportSecurity: {
      NSAllowsArbitraryLoads: false,
      NSAllowsLocalNetworking: true,
    },
    // Standard HTTPS-only export compliance skip for App Store Connect / EAS.
    // No custom/non-exempt crypto beyond OS TLS.
    ITSAppUsesNonExemptEncryption: false,
    UIBackgroundModes: ['remote-notification'],
  };

  // Present plugins: SecureStore, Image Picker, Splash, Router, Dev Client,
  // Notifications (permission strings + APNs entitlement for .rn Dev Build).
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
        // Color only applies on Android notification icon tint.
        color: '#891E2B',
        defaultChannel: 'default',
        // Keep remote notifications enabled so APNs entitlement is present on .rn.
        enableBackgroundRemoteNotifications: true,
      },
    ],
  ];

  return {
    ...config,
    name: 'わせわせ Dev',
    slug: 'wasewase',
    // CFBundleShortVersionString must be numeric (x.y.z). Dev branding is the
    // display name + .rn bundle id — never put "-dev" in version.
    version: '2.0.0',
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
        projectId: easProjectId,
      },
    },
    // OTA / EAS Update is intentionally OFF for Development Builds.
    // eas.json must NOT set build.*.channel while updates are disabled —
    // channel forces expo-updates + updates.url, which dynamic config
    // cannot auto-receive from `eas build` (and we do not want prod OTA).
    updates: {
      enabled: false,
    },
    runtimeVersion: {
      policy: 'appVersion',
    },
  };
};
