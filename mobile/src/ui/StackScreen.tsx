/**
 * Stack (non-tab) screen shell.
 *
 * iOS 26+: react-native-screens lays content under the opaque navigation bar and
 * relies on its own SafeAreaView. Nested SafeAreaView / FlashList layouts on DM &
 * notifications were still drawing under the header. We disable the RNS top edge
 * on these screens and clear the header via HeaderHeightContext (no hard-coded
 * pixel paddings).
 *
 * Pre-iOS 26: native stack already positions content below the header → pad 0.
 * Tabs keep edges={[]} and must NOT use this wrapper (avoids the PR #64 gap).
 */
import { useNavigation } from 'expo-router';
import {
  createContext,
  useContext,
  useLayoutEffect,
  type Context,
  type ReactNode,
} from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand } from '@/constants/theme';

const FallbackHeaderHeightContext = createContext<number | undefined>(undefined);

function resolveHeaderHeightContext(): Context<number | undefined> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-router/build/react-navigation/elements/Header/HeaderHeightContext.js');
    if (mod?.HeaderHeightContext) {
      return mod.HeaderHeightContext as Context<number | undefined>;
    }
  } catch {
    // Web / unit tests without the native stack.
  }
  return FallbackHeaderHeightContext;
}

const HeaderHeightContext = resolveHeaderHeightContext();

function isIOS26OrHigher(): boolean {
  return Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 26;
}

export function useStackHeaderClearance(): number {
  const headerHeight = useContext(HeaderHeightContext);
  if (!isIOS26OrHigher()) return 0;
  if (typeof headerHeight !== 'number' || headerHeight <= 0) return 0;
  return headerHeight;
}

/**
 * KeyboardAvoidingView offset when the chat composer sits in a StackScreen.
 * iOS 26 StackScreen already pads by header height → offset 0.
 * Older iOS: native stack places content below header; use live header height.
 */
export function useStackKeyboardOffset(): number {
  const headerHeight = useContext(HeaderHeightContext);
  const clearance = useStackHeaderClearance();
  if (clearance > 0) return 0;
  if (typeof headerHeight === 'number' && headerHeight > 0) return headerHeight;
  return 0;
}

type StackScreenProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** SafeArea edges for home indicator / landscape — never top on purpose. */
  edges?: ('bottom' | 'left' | 'right')[];
  /**
   * When false, skip iOS 26 header clearance (rare: custom absolute headers).
   * Default true.
   */
  clearStackHeader?: boolean;
};

export function StackScreen({
  children,
  style,
  edges = ['bottom'],
  clearStackHeader = true,
}: StackScreenProps) {
  const navigation = useNavigation();
  const clearance = useStackHeaderClearance();
  const pad = clearStackHeader ? clearance : 0;

  useLayoutEffect(() => {
    if (!clearStackHeader || !isIOS26OrHigher()) return;
    // Prevent double top inset: we apply header height ourselves.
    navigation.setOptions({
      unstable_nativeProps: {
        unstable_safeAreaEdges: { top: false },
      },
    } as never);
  }, [navigation, clearStackHeader]);

  return (
    <SafeAreaView style={[styles.safe, style]} edges={edges}>
      {pad > 0 ? (
        <View style={[styles.body, { paddingTop: pad }]}>{children}</View>
      ) : (
        children
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  body: { flex: 1 },
});
