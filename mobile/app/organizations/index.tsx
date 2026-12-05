import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { router, Stack } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { fetchMeOrganizations, type OrganizationCard } from '@/src/api/organizations';
import { queryKeys } from '@/src/api/queryKeys';
import { fetchSearch } from '@/src/api/search';
import { useAuth } from '@/src/auth/AuthProvider';

type Row =
  | { kind: 'section'; title: string }
  | { kind: 'org'; org: OrganizationCard };

export default function OrganizationsIndexScreen() {
  const { status, me } = useAuth();
  const userId = me?.user?.id ?? null;
  const [draft, setDraft] = useState('');
  const deferredQ = useDeferredValue(draft.trim());

  const meOrgsQuery = useQuery({
    queryKey: queryKeys.meOrganizations(userId),
    enabled: status === 'authenticated',
    queryFn: ({ signal }) => fetchMeOrganizations({ signal }),
    staleTime: 30_000,
  });

  const searchQuery = useQuery({
    queryKey: queryKeys.search(userId, deferredQ, 'users'),
    enabled: status !== 'bootstrapping' && deferredQ.length > 0,
    queryFn: ({ signal }) =>
      fetchSearch({ q: deferredQ, tab: 'users' }, { signal }),
    staleTime: 20_000,
  });

  const rows = useMemo(() => {
    const out: Row[] = [];
    if (deferredQ.length > 0) {
      const orgs: OrganizationCard[] = [];
      for (const row of searchQuery.data?.results ?? []) {
        if (row.kind === 'organization' && row.organization) {
          orgs.push(row.organization as OrganizationCard);
        }
      }
      for (const org of (searchQuery.data?.organizations as OrganizationCard[]) ?? []) {
        if (!orgs.some((o) => o.id === org.id)) orgs.push(org);
      }
      out.push({ kind: 'section', title: '検索結果' });
      for (const org of orgs) out.push({ kind: 'org', org });
      return out;
    }
    const mine = meOrgsQuery.data?.organizations ?? [];
    if (mine.length) {
      out.push({ kind: 'section', title: '参加・管理中' });
      for (const org of mine) out.push({ kind: 'org', org });
    }
    return out;
  }, [deferredQ, searchQuery.data, meOrgsQuery.data]);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: '学生団体' }} />
      <View style={styles.header}>
        <Text style={styles.lead}>
          団体を検索するか、管理中の団体を開きます
        </Text>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="団体名・スラッグで検索"
          placeholderTextColor={brand.muted}
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
        />
      </View>

      {status !== 'authenticated' && deferredQ.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.hint}>ログインすると管理中の団体が表示されます</Text>
          <Pressable style={styles.btn} onPress={() => router.push('/login')}>
            <Text style={styles.btnText}>ログイン</Text>
          </Pressable>
        </View>
      ) : (meOrgsQuery.isPending || searchQuery.isPending) && rows.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : (
        <FlashList
          data={rows}
          keyExtractor={(item, index) =>
            item.kind === 'section'
              ? `section-${item.title}`
              : `org-${item.org.id}-${index}`
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              {deferredQ
                ? '該当する団体がありません'
                : '管理中の団体はまだありません。上で検索してみてください。'}
            </Text>
          }
          renderItem={({ item }) => {
            if (item.kind === 'section') {
              return <Text style={styles.section}>{item.title}</Text>;
            }
            const org = item.org;
            return (
              <Pressable
                style={styles.row}
                onPress={() => router.push(`/organizations/${org.slug}`)}
                accessibilityRole="button"
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {(org.name || '?').slice(0, 1)}
                  </Text>
                </View>
                <View style={styles.meta}>
                  <Text style={styles.name} numberOfLines={1}>
                    {org.name}
                    {org.is_verified ? ' ✓' : ''}
                  </Text>
                  <Text style={styles.slug} numberOfLines={1}>
                    /{org.slug}
                    {org.my_role ? ` · ${org.my_role}` : ''}
                  </Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm },
  lead: { ...typography.meta, color: brand.muted },
  input: {
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: brand.surface,
    color: brand.ink,
    ...typography.body,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  hint: { ...typography.body, color: brand.muted, textAlign: 'center' },
  btn: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  btnText: { color: '#fff', fontWeight: '700' },
  section: {
    ...typography.meta,
    color: brand.muted,
    fontWeight: '700',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
    backgroundColor: brand.surface,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: brand.wine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontWeight: '700' },
  meta: { flex: 1, justifyContent: 'center' },
  name: { ...typography.body, fontWeight: '700', color: brand.ink },
  slug: { ...typography.meta, color: brand.muted, marginTop: 2 },
  empty: {
    ...typography.body,
    color: brand.muted,
    textAlign: 'center',
    padding: spacing.xl,
  },
});
