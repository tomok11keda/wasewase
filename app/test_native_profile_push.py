"""A→B→A push ownership follows the active native profile (disposable DB only)."""
import json
from django.core.cache import cache
from django.test import Client, TestCase, override_settings
from .models import User, DevicePushToken
from .native_jwt_services import issue_token_pair
from .account_identity_services import create_linked_profile, ensure_identity


@override_settings(
    WASE_NATIVE_JWT_AUTH_ENABLED=True,
    WASE_JWT_SIGNING_KEY='native-profile-push-test-signing-key',
    BROWSE_MODE_GATE_ENABLED=False,
    ALLOWED_HOSTS=['testserver'],
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
)
class NativeProfilePushOwnershipTests(TestCase):
    def setUp(self):
        cache.clear()
        self.a = User.objects.create_user(
            email='push-prof-a@waseda.jp',
            username='pushprofa',
            password='test-password',
            is_active=True,
        )
        ensure_identity(self.a)
        self.b = create_linked_profile(self.a, username='pushprofb', display_name='B')
        self.pair = issue_token_pair(self.a)
        self.client = Client()
        self.fcm = 'fcm-linked-profile-device-token-aaaaaaaa'

    def _auth(self, pair):
        return {'HTTP_AUTHORIZATION': f'Bearer {pair.access_token}'}

    def _register(self, pair):
        return self.client.post(
            '/api/push-token/',
            data=json.dumps({'token': self.fcm, 'platform': 'ios'}),
            content_type='application/json',
            **self._auth(pair),
        )

    def _switch(self, pair, user_id):
        return self.client.post(
            '/api/v1/native/auth/switch-profile/',
            data=json.dumps({'refresh_token': pair.refresh_token, 'user_id': user_id}),
            content_type='application/json',
            **self._auth(pair),
        )

    def test_aba_switch_rebinds_same_fcm_token(self):
        r = self._register(self.pair)
        self.assertEqual(r.status_code, 200, r.content)
        row = DevicePushToken.objects.get(token=self.fcm)
        self.assertEqual(row.user_id, self.a.pk)

        switched = self._switch(self.pair, self.b.pk)
        self.assertEqual(switched.status_code, 200, switched.content)
        body = switched.json()
        pair_b = type('P', (), {
            'access_token': body['access_token'],
            'refresh_token': body['refresh_token'],
        })()
        self.assertEqual(self._register(pair_b).status_code, 200)
        row = DevicePushToken.objects.get(token=self.fcm)
        self.assertEqual(row.user_id, self.b.pk)
        self.assertEqual(DevicePushToken.objects.filter(token=self.fcm).count(), 1)

        switched_back = self._switch(pair_b, self.a.pk)
        self.assertEqual(switched_back.status_code, 200, switched_back.content)
        body_a = switched_back.json()
        pair_a2 = type('P', (), {
            'access_token': body_a['access_token'],
            'refresh_token': body_a['refresh_token'],
        })()
        self.assertEqual(self._register(pair_a2).status_code, 200)
        row = DevicePushToken.objects.get(token=self.fcm)
        self.assertEqual(row.user_id, self.a.pk)
        self.assertEqual(DevicePushToken.objects.filter(token=self.fcm).count(), 1)

    def test_transfer_without_followup_post_and_reject_delayed_old_session(self):
        self.assertEqual(self._register(self.pair).status_code, 200)
        other = DevicePushToken.objects.create(
            user=self.a, token='other-installation-aaaaaaaaaaaa', platform='ios',
        )
        switched = self.client.post(
            '/api/v1/native/auth/switch-profile/',
            data=json.dumps({'refresh_token': self.pair.refresh_token,
                             'user_id': self.b.pk, 'push_token': self.fcm}),
            content_type='application/json', **self._auth(self.pair),
        )
        self.assertEqual(switched.status_code, 200)
        self.assertEqual(DevicePushToken.objects.get(token=self.fcm).user_id, self.b.pk)
        other.refresh_from_db()
        self.assertEqual(other.user_id, self.a.pk)
        self.assertEqual(self._register(self.pair).status_code, 409)
        self.assertEqual(DevicePushToken.objects.get(token=self.fcm).user_id, self.b.pk)
        back = self.client.post(
            '/api/v1/native/auth/switch-profile/',
            data=json.dumps({'refresh_token': switched.json()['refresh_token'],
                             'user_id': self.a.pk, 'push_token': self.fcm}),
            content_type='application/json',
            HTTP_AUTHORIZATION='Bearer ' + switched.json()['access_token'],
        )
        self.assertEqual(back.status_code, 200)
        self.assertEqual(DevicePushToken.objects.get(token=self.fcm).user_id, self.a.pk)
        self.assertEqual(DevicePushToken.objects.count(), 2)

    def test_rejected_switch_does_not_move_device(self):
        self.assertEqual(self._register(self.pair).status_code, 200)
        response = self.client.post(
            '/api/v1/native/auth/switch-profile/',
            data=json.dumps({'refresh_token': 'invalid', 'user_id': self.b.pk,
                             'push_token': self.fcm}),
            content_type='application/json', **self._auth(self.pair),
        )
        self.assertEqual(response.status_code, 401)
        self.assertEqual(DevicePushToken.objects.get(token=self.fcm).user_id, self.a.pk)

    def test_non_owner_cannot_transfer_someone_elses_token(self):
        outsider = User.objects.create_user(
            email='unrelated@waseda.jp', username='unrelated', is_active=True,
        )
        device = DevicePushToken.objects.create(
            user=outsider, token=self.fcm, platform='ios',
        )
        response = self.client.post(
            '/api/v1/native/auth/switch-profile/',
            data=json.dumps({'refresh_token': self.pair.refresh_token,
                             'user_id': self.b.pk, 'push_token': self.fcm}),
            content_type='application/json', **self._auth(self.pair),
        )
        self.assertEqual(response.status_code, 200)
        device.refresh_from_db()
        self.assertEqual(device.user_id, outsider.pk)
