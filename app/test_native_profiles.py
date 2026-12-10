"""Native transitions use only disposable Django TestCase databases."""
import json
from unittest.mock import patch
from django.core.cache import cache
from django.test import Client, TestCase, override_settings
from django.utils import timezone
from .models import User, NativeRefreshToken, DevicePushToken
from .native_jwt_services import hash_refresh_secret, issue_token_pair
from .account_identity_services import create_linked_profile, ensure_identity


@override_settings(WASE_NATIVE_JWT_AUTH_ENABLED=True,
    WASE_JWT_SIGNING_KEY='native-profiles-test-only-signing-key',
    BROWSE_MODE_GATE_ENABLED=False, ALLOWED_HOSTS=['testserver'],
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class NativeProfileTests(TestCase):
    def setUp(self):
        cache.clear()
        self.a = User.objects.create_user(email='profiles-a@waseda.jp', username='profilea', password='test-password', is_active=True)
        self.other = User.objects.create_user(email='profiles-other@waseda.jp', username='profileother', password='test-password', is_active=True)
        self.pair = issue_token_pair(self.a)
        self.client = Client(enforce_csrf_checks=True)

    def call(self, action, pair=None, **data):
        pair = pair or self.pair
        path = '/api/v1/native/auth/switch-profile/' if action == 'switch' else f'/api/v1/native/auth/profiles/{action}/'
        return self.client.post(path, data=json.dumps({'refresh_token': pair.refresh_token, **data}), content_type='application/json', HTTP_AUTHORIZATION=f'Bearer {pair.access_token}')

    def alt(self):
        ensure_identity(self.a)
        return create_linked_profile(self.a, username='profileb', display_name='B')

    def test_create_returns_jwt_without_session_cookie(self):
        other_session = issue_token_pair(self.a)
        r = self.call('create', username='profileb', display_name='B')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertNotEqual(r.json()['me']['user']['id'], self.a.id)
        self.assertEqual(len(r.json()['me']['linked_profiles']), 2)
        self.assertNotIn('sessionid', r.cookies)
        self.assertNotIn('_auth_user_id', self.client.session)
        self.assertIsNotNone(NativeRefreshToken.objects.get(token_hash=hash_refresh_secret(self.pair.refresh_token)).revoked_at)
        self.assertIsNone(NativeRefreshToken.objects.get(token_hash=hash_refresh_secret(other_session.refresh_token)).revoked_at)

    def test_foreign_missing_and_expired_refresh_do_not_mutate(self):
        other = issue_token_pair(self.other)
        for raw in ['', other.refresh_token, 'invalid']:
            r = self.call('create', refresh_token=raw, username='profileb', display_name='B')
            self.assertIn(r.status_code, (400, 401))
        NativeRefreshToken.objects.filter(token_hash=hash_refresh_secret(self.pair.refresh_token)).update(expires_at=timezone.now())
        self.assertEqual(self.call('create', username='profileb', display_name='B').status_code, 401)
        self.assertEqual(User.objects.count(), 2)
        self.assertIsNone(NativeRefreshToken.objects.get(token_hash=hash_refresh_secret(other.refresh_token)).revoked_at)

    def test_replay_cannot_create_twice(self):
        self.assertEqual(self.call('create', username='profileb', display_name='B').status_code, 200)
        self.assertEqual(self.call('create', username='profilec', display_name='C').status_code, 401)
        self.assertEqual(User.objects.count(), 3)

    def test_limit_failure_preserves_current_session(self):
        self.alt()
        self.assertEqual(self.call('create', username='profilec', display_name='C').status_code, 400)
        self.assertIsNone(NativeRefreshToken.objects.get(token_hash=hash_refresh_secret(self.pair.refresh_token)).revoked_at)

    def test_switch_same_person_only_and_no_all_session_revoke(self):
        b = self.alt()
        self.assertEqual(self.call('switch', user_id=self.other.pk).status_code, 403)
        other_session = issue_token_pair(self.a)
        r = self.call('switch', user_id=b.pk)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()['me']['user']['id'], b.pk)
        self.assertIsNone(NativeRefreshToken.objects.get(token_hash=hash_refresh_secret(other_session.refresh_token)).revoked_at)
        self.assertEqual(self.call('switch', user_id=b.pk).status_code, 401)

    def test_failed_issue_rolls_back_created_profile_and_revocation(self):
        with patch('app.native_profile_services.issue_token_pair', side_effect=RuntimeError('test issue failure')):
            with self.assertRaises(RuntimeError):
                self.call('create', username='profileb', display_name='B')
        self.assertFalse(User.objects.filter(username='profileb').exists())
        self.assertIsNone(NativeRefreshToken.objects.get(token_hash=hash_refresh_secret(self.pair.refresh_token)).revoked_at)

    def test_delete_current_returns_remaining_jwt_and_preserves_credentials(self):
        b = self.alt()
        DevicePushToken.objects.create(user=self.a, token='test-device-only')
        r = self.call('delete', user_id=self.a.pk, confirmation='DELETE_PROFILE')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()['me']['user']['id'], b.pk)
        b.refresh_from_db()
        self.assertEqual(b.email, 'profiles-a@waseda.jp')
        self.assertTrue(b.check_password('test-password'))
        self.assertFalse(User.objects.filter(pk=self.a.pk).exists())
        self.assertEqual(DevicePushToken.objects.count(), 0)
        self.assertNotIn('sessionid', r.cookies)

    def test_delete_requires_exact_confirmation_and_current_id(self):
        b = self.alt()
        for fields in [{}, {'user_id': b.pk, 'confirmation': 'DELETE_PROFILE'}, {'user_id': self.a.pk, 'confirmation': 'DELETE_ALL_PROFILES'}]:
            self.assertEqual(self.call('delete', **fields).status_code, 400)
        self.assertTrue(User.objects.filter(pk=self.a.pk).exists())

    def test_delete_accepts_string_user_id_confirmation(self):
        """JSON clients may send user_id as a decimal string; coerce before compare."""
        b = self.alt()
        r = self.call('delete', user_id=str(self.a.pk), confirmation='DELETE_PROFILE')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()['me']['user']['id'], b.pk)
        self.assertFalse(User.objects.filter(pk=self.a.pk).exists())

    def test_last_profile_requires_explicit_withdrawal(self):
        self.assertEqual(self.call('delete', user_id=self.a.pk, confirmation='DELETE_PROFILE').json()['error'], 'withdrawal_required')
        self.assertTrue(User.objects.filter(pk=self.a.pk).exists())
        r = self.call('withdraw', user_id=self.a.pk, confirmation='DELETE_ALL_PROFILES')
        self.assertEqual(r.status_code, 200)
        self.assertFalse(r.json()['me']['authenticated'])
        self.assertNotIn('access_token', r.json())
        self.assertTrue(User.objects.filter(pk=self.other.pk).exists())

    def test_withdraw_deletes_linked_profiles_only(self):
        b = self.alt()
        r = self.call('withdraw', user_id=self.a.pk, confirmation='DELETE_ALL_PROFILES')
        self.assertEqual(r.status_code, 200)
        self.assertFalse(User.objects.filter(pk__in=[self.a.pk, b.pk]).exists())
        self.assertTrue(User.objects.filter(pk=self.other.pk).exists())

    @override_settings(WASE_NATIVE_JWT_AUTH_ENABLED=False)
    def test_disabled(self):
        self.assertEqual(self.call('create', username='profileb', display_name='B').status_code, 404)
