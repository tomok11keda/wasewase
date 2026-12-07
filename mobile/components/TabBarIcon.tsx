import { SymbolView } from 'expo-symbols';
import { Platform, Text, type ColorValue } from 'react-native';

/**
 * Tab icons: SF Symbols / Material on native.
 * On web, expo-symbols frequently fails to size/align and collapses the tab bar —
 * use a compact Unicode glyph instead so `expo start --web` stays usable for smoke.
 */
export function TabBarIcon({
  color,
  ios,
  android,
  webGlyph,
}: {
  color: ColorValue;
  ios: string;
  android: string;
  webGlyph: string;
}) {
  const tint = color ?? '#891E2B';
  if (Platform.OS === 'web') {
    return (
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no"
        style={{
          color: tint,
          fontSize: 18,
          lineHeight: 22,
          width: 26,
          textAlign: 'center',
        }}>
        {webGlyph}
      </Text>
    );
  }

  return (
    <SymbolView
      // SF Symbol / Material names vary by platform; keep loose for tab set.
      name={{ ios, android, web: android } as never}
      tintColor={tint}
      size={26}
    />
  );
}
