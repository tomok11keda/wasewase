/**
 * Phase C: linked-profile UI parity with SPA copy / confirmations (static).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { load } from './lib/load_ts.mjs';

const helpers = load('src/features/linkedProfiles/linkedProfiles.ts', {
  '@/src/auth/types': {},
});

test('linked profile helpers match SPA can_add / max / confirm copy', () => {
  assert.equal(helpers.canAddLinkedProfile({ can_add_linked_profile: true }), true);
  assert.equal(helpers.linkedProfileMax({}), 2);
  assert.equal(helpers.linkedProfileMax({ linked_profile_max: 3 }), 3);
  const sibling = helpers.accountDeletionConfirmMessage({
    entireIdentity: false,
    hasSibling: true,
    currentHandle: 'alice',
  });
  assert.match(sibling, /@alice を削除/);
  assert.match(sibling, /もう一方のプロフィールは残ります/);
  const withdraw = helpers.accountDeletionConfirmMessage({
    entireIdentity: true,
    hasSibling: true,
    currentHandle: 'alice',
  });
  assert.match(withdraw, /完全退会/);
  assert.match(withdraw, /紐づくすべてのプロフィール/);
});

test('settings screens wire switcher, create, delete, and withdraw', () => {
  const settings = readFileSync(
    new URL('../app/settings/index.tsx', import.meta.url),
    'utf8'
  );
  assert.match(settings, /LinkedProfileSwitcher/);
  assert.match(settings, /DELETE_PROFILE/);
  assert.match(settings, /DELETE_ALL_PROFILES/);
  assert.match(settings, /WaseWaseから完全退会/);
  assert.match(settings, /アカウントを削除/);

  const create = readFileSync(
    new URL('../app/settings/linked-account.tsx', import.meta.url),
    'utf8'
  );
  assert.match(create, /type: 'create'/);
  assert.match(create, /アカウントを追加して切り替える/);
  assert.match(create, /大学メールの再認証は不要です/);

  const switcher = readFileSync(
    new URL('../src/ui/LinkedProfileSwitcher.tsx', import.meta.url),
    'utf8'
  );
  assert.match(switcher, /changeProfile\(\{ type: 'switch'/);
  assert.match(switcher, /アカウントを追加/);
  assert.match(switcher, /settings\/linked-account/);
});
