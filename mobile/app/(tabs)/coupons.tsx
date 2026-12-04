import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { featureFlags } from '@/constants/theme';

export default function CouponsScreen() {
  return (
    <PlaceholderScreen
      title="クーポン"
      body={
        featureFlags.couponsEnabled
          ? 'クーポン機能は有効フラグですが、まだモックのみです。'
          : 'パートナー準備まで feature flag OFF 想定のプレビュー枠です。ビジネス実装は未着手。'
      }
    />
  );
}
