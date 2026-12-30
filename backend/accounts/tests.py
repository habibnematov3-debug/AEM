import json
from datetime import time, timedelta
from unittest.mock import MagicMock, patch

from django.db import connection
from django.db import ProgrammingError
from django.test import Client, TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .auth_tokens import issue_auth_token
from .core_schema import ensure_core_schema
from .google_auth import GoogleTokenVerificationError
from .models import AEMUser, Event, EventLike, Notification, Participation, UserSettings
from .participation_ops import calculate_no_show_count
from .serializers import AdminUserUpdateSerializer, EventSerializer


class AttendanceMetricsTests(TestCase):
    def test_calculate_no_show_count(self):
        self.assertEqual(calculate_no_show_count(5, 3), 2)
        self.assertEqual(calculate_no_show_count(2, 2), 0)
        self.assertEqual(calculate_no_show_count(1, 4), 0)


class UnmanagedModelTablesMixin:
    required_models = (AEMUser, UserSettings, Event, Participation, EventLike)

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        existing_tables = set(connection.introspection.table_names())
        cls._created_models = []

        with connection.schema_editor() as schema_editor:
            for model in cls.required_models:
                if model._meta.db_table in existing_tables:
                    continue
                schema_editor.create_model(model)
                cls._created_models.append(model)
                existing_tables.add(model._meta.db_table)

    @classmethod
    def tearDownClass(cls):
        try:
            with connection.schema_editor() as schema_editor:
                for model in reversed(getattr(cls, '_created_models', [])):
                    schema_editor.delete_model(model)
        finally:
            super().tearDownClass()


class RecommendedEventsAPIViewTests(UnmanagedModelTablesMixin, TestCase):
    def setUp(self):
        self.client = Client()
        self._sequence = 0
        self.now = timezone.now()
        self.today = timezone.localdate()
        self.current_user = self.create_user('student@example.com', 'Student')
        self.creator = self.create_user('organizer@example.com', 'Organizer')

    def create_user(self, email, name):
        return AEMUser.objects.create(
            full_name=name,
            email=email,
            password_hash='not-used',
            role=AEMUser.Roles.STUDENT,
            is_active=True,
            last_seen_at=self.now,
            created_at=self.now,
            updated_at=self.now,
        )

    def create_event(
        self,
        *,
        title,
        category,
        days_ahead=1,
        moderation_status=Event.ModerationStatuses.APPROVED,
        creator=None,
    ):
        self._sequence += 1
        return Event.objects.create(
            creator=creator or self.creator,
            title=title,
            description=f'{title} description',
            category=category,
            location='Campus Hall',
            image_url='',
            event_date=self.today + timedelta(days=days_ahead),
            start_time=time(10, 0),
            end_time=time(12, 0),
            moderation_status=moderation_status,
            capacity=50,
            created_at=self.now + timedelta(minutes=self._sequence),
            updated_at=self.now + timedelta(minutes=self._sequence),
        )

    def create_participation(self, *, user, event, status=Participation.Statuses.JOINED):
        return Participation.objects.create(
            user=user,
            event=event,
            status=status,
            joined_at=self.now,
            checked_in_at=None,
            reminder_sent_at=None,
        )

    def add_join_count(self, event, count):
        for index in range(count):
            attendee = self.create_user(
                f'attendee-{event.id}-{index}@example.com',
                f'Attendee {event.id}-{index}',
            )
            self.create_participation(user=attendee, event=event)

    def auth_headers(self):
        return {
            'HTTP_AUTHORIZATION': f'Bearer {issue_auth_token(self.current_user)}',
        }

    def test_recommended_events_requires_authentication(self):
        response = self.client.get(reverse('events-recommended'))

        self.assertEqual(response.status_code, 401)

    def test_recommended_events_prioritize_joined_categories_then_liked_categories(self):
        liked_history = self.create_event(
            title='Liked Art History',
            category='art',
            days_ahead=-2,
        )
        joined_history = self.create_event(
            title='Joined Tech History',
            category='tech',
            days_ahead=-2,
        )
        EventLike.objects.create(user=self.current_user, event=liked_history, created_at=self.now)
        self.create_participation(user=self.current_user, event=joined_history)

        tech_pick = self.create_event(title='Tech Candidate', category='tech')
        art_pick = self.create_event(title='Art Candidate', category='art')
        general_pick = self.create_event(title='General Candidate', category='general')
        waitlisted_pick = self.create_event(title='Waitlisted Candidate', category='tech')
        past_pick = self.create_event(title='Past Candidate', category='tech', days_ahead=-1)

        self.add_join_count(art_pick, 4)
        self.add_join_count(general_pick, 8)
        self.create_participation(
            user=self.current_user,
            event=waitlisted_pick,
            status=Participation.Statuses.WAITLISTED,
        )

        response = self.client.get(reverse('events-recommended'), **self.auth_headers())

        self.assertEqual(response.status_code, 200)
        result_ids = [item['id'] for item in response.json()['results']]

        self.assertEqual(
            result_ids[:3],
            [tech_pick.id, art_pick.id, general_pick.id],
        )
        self.assertNotIn(waitlisted_pick.id, result_ids)
        self.assertNotIn(past_pick.id, result_ids)
        self.assertNotIn(joined_history.id, result_ids)

    def test_recommended_events_fall_back_to_popularity_with_category_diversity(self):
        music_events = [
            self.create_event(title=f'Music {index}', category='music')
            for index in range(1, 5)
        ]
        tech_events = [
            self.create_event(title=f'Tech {index}', category='tech')
            for index in range(1, 3)
        ]
        art_event = self.create_event(title='Art 1', category='art')

        for event, joined_count in zip(music_events, [9, 8, 7, 6], strict=True):
            self.add_join_count(event, joined_count)
        for event, joined_count in zip(tech_events, [5, 4], strict=True):
            self.add_join_count(event, joined_count)
        self.add_join_count(art_event, 3)

        response = self.client.get(reverse('events-recommended'), **self.auth_headers())

        self.assertEqual(response.status_code, 200)
        results = response.json()['results']
        result_ids = [item['id'] for item in results]
        music_count = sum(1 for item in results if item['category'] == 'music')

        self.assertEqual(
            result_ids,
            [
                music_events[0].id,
                music_events[1].id,
                music_events[2].id,
                tech_events[0].id,
                tech_events[1].id,
                art_event.id,
            ],
        )
        self.assertEqual(music_count, 3)


class EventCreateAPIViewTests(UnmanagedModelTablesMixin, TestCase):
    def setUp(self):
        self.client = Client()
        self.now = timezone.now()
        self.today = timezone.localdate() + timedelta(days=1)
        self.organizer = AEMUser.objects.create(
            full_name='Organizer',
            email='organizer-create@example.com',
            password_hash='not-used',
            role=AEMUser.Roles.ORGANIZER,
            is_active=True,
            last_seen_at=self.now,
            created_at=self.now,
            updated_at=self.now,
        )

    def auth_headers(self):
        return {
            'HTTP_AUTHORIZATION': f'Bearer {issue_auth_token(self.organizer)}',
        }

    def test_create_event_allows_missing_end_time(self):
        response = self.client.post(
            reverse('events-list-create'),
            data=json.dumps(
                {
                    'title': 'Open Workshop',
                    'description': 'Hands-on workshop for new organizers.',
                    'category': 'general',
                    'location': 'Main Hall',
                    'event_date': self.today.isoformat(),
                    'start_time': '10:00:00',
                },
            ),
            content_type='application/json',
            **self.auth_headers(),
        )

        self.assertEqual(response.status_code, 201)
        payload = response.json()

        self.assertEqual(payload['event']['start_time'], '10:00:00')
        # A missing end time defaults to one hour after the start.
        self.assertEqual(payload['event']['end_time'], '11:00:00')

    def test_create_event_rejects_blank_description(self):
        response = self.client.post(
            reverse('events-list-create'),
            data=json.dumps(
                {
                    'title': 'Workshop Without Details',
                    'description': '   ',
                    'category': 'general',
                    'location': 'Main Hall',
                    'event_date': self.today.isoformat(),
                    'start_time': '10:00:00',
                },
            ),
            content_type='application/json',
            **self.auth_headers(),
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()['description'], ['Description is required.'])

    def test_create_event_rejects_non_later_end_time(self):
        response = self.client.post(
            reverse('events-list-create'),
            data=json.dumps(
                {
                    'title': 'Broken Workshop',
                    'description': 'Valid description',
                    'category': 'general',
                    'location': 'Main Hall',
                    'event_date': self.today.isoformat(),
                    'start_time': '10:00:00',
                    'end_time': '10:00:00',
                },
            ),
            content_type='application/json',
            **self.auth_headers(),
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.json()['end_time'],
            ['End time must be later than start time.'],
        )


class OwnerFlagTests(UnmanagedModelTablesMixin, TestCase):
    @override_settings(AEM_OWNER_EMAILS=('owner@example.com',))
    def test_user_is_owner_uses_configured_owner_emails(self):
        now = timezone.now()
        user = AEMUser.objects.create(
            full_name='Owner',
            email='owner@example.com',
            password_hash='not-used',
            role=AEMUser.Roles.ADMIN,
            is_active=True,
            last_seen_at=now,
            created_at=now,
            updated_at=now,
        )

        self.assertTrue(user.is_owner)


class CoreSchemaBootstrapTests(TestCase):
    @patch('accounts.core_schema.connection')
    def test_ensure_core_schema_bootstraps_optional_columns(self, mock_connection):
        mock_connection.vendor = 'postgresql'
        mock_cursor = MagicMock()
        mock_connection.cursor.return_value.__enter__.return_value = mock_cursor

        self.assertTrue(ensure_core_schema())

        executed_sql = '\n'.join(sql_call.args[0] for sql_call in mock_cursor.execute.call_args_list)
        self.assertIn('ALTER TABLE notifications ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ NULL', executed_sql)
        self.assertIn(
            'ALTER TABLE notifications ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()',
            executed_sql,
        )
        self.assertIn(
            'ALTER TABLE events ADD COLUMN IF NOT EXISTS rejection_reason TEXT NULL',
            executed_sql,
        )
        self.assertIn(
            'ALTER TABLE participations ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ NULL',
            executed_sql,
        )


class NotificationListAPIViewResilienceTests(UnmanagedModelTablesMixin, TestCase):
    def setUp(self):
        self.client = Client()
        self.now = timezone.now()
        self.user = AEMUser.objects.create(
            full_name='Notify User',
            email='notify@example.com',
            password_hash='not-used',
            role=AEMUser.Roles.STUDENT,
            is_active=True,
            last_seen_at=self.now,
            created_at=self.now,
            updated_at=self.now,
        )

    def auth_headers(self):
        return {
            'HTTP_AUTHORIZATION': f'Bearer {issue_auth_token(self.user)}',
        }

    @patch('accounts.views.ensure_core_schema', return_value=True)
    @patch(
        'accounts.views._build_notifications_payload',
        side_effect=[
            ProgrammingError('column notifications.read_at does not exist'),
            {'results': [], 'unread_count': 0},
        ],
    )
    def test_notifications_retry_after_schema_repair(self, mock_payload_builder, mock_ensure_core_schema):
        response = self.client.get(reverse('notifications-list'), **self.auth_headers())

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['unread_count'], 0)
        self.assertEqual(mock_payload_builder.call_count, 2)
        mock_ensure_core_schema.assert_called_once()


class AdminDashboardAPIViewResilienceTests(UnmanagedModelTablesMixin, TestCase):
    def setUp(self):
        self.client = Client()
        self.now = timezone.now()
        self.admin = AEMUser.objects.create(
            full_name='Admin User',
            email='admin@example.com',
            password_hash='not-used',
            role=AEMUser.Roles.ADMIN,
            is_active=True,
            last_seen_at=self.now,
            created_at=self.now,
            updated_at=self.now,
        )

    def auth_headers(self):
        return {
            'HTTP_AUTHORIZATION': f'Bearer {issue_auth_token(self.admin)}',
        }

    @patch('accounts.views.ensure_core_schema', return_value=True)
    @patch(
        'accounts.views._build_admin_dashboard_payload',
        side_effect=[
            ProgrammingError('column participations.checked_in_at does not exist'),
            {
                'stats': {'users': 1},
                'activity_timeline': [],
                'recent_events': [],
                'recent_users': [],
                'recent_participations': [],
            },
        ],
    )
    def test_admin_dashboard_retries_after_schema_repair(
        self,
        mock_dashboard_builder,
        mock_ensure_core_schema,
    ):
        response = self.client.get(reverse('admin-dashboard'), **self.auth_headers())

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['stats']['users'], 1)
        self.assertEqual(mock_dashboard_builder.call_count, 2)
        mock_ensure_core_schema.assert_called_once()


class EventSerializerResilienceTests(UnmanagedModelTablesMixin, TestCase):
    def setUp(self):
        self.now = timezone.now()
        self.creator = AEMUser.objects.create(
            full_name='Serializer Debug',
            email='serializer-debug@example.com',
            password_hash='not-used',
            role=AEMUser.Roles.STUDENT,
            is_active=True,
            last_seen_at=self.now,
            created_at=self.now,
            updated_at=self.now,
        )
        self.event = Event.objects.create(
            creator=self.creator,
            title='Serializer Debug Event',
            description='Debug',
            category='general',
            location='Campus Hall',
            image_url='',
            event_date=timezone.localdate() + timedelta(days=1),
            start_time=time(10, 0),
            end_time=time(12, 0),
            moderation_status=Event.ModerationStatuses.APPROVED,
            capacity=10,
            created_at=self.now,
            updated_at=self.now,
        )

    def test_event_serializer_tolerates_optional_metric_query_errors(self):
        original_participation_filter = Participation.objects.filter
        original_like_filter = EventLike.objects.filter

        def flaky_participation_filter(*args, **kwargs):
            if 'checked_in_at__isnull' in kwargs:
                raise ProgrammingError('column participations.checked_in_at does not exist')
            return original_participation_filter(*args, **kwargs)

        def flaky_like_filter(*args, **kwargs):
            raise ProgrammingError('relation event_likes does not exist')

        with patch.object(Participation.objects, 'filter', side_effect=flaky_participation_filter):
            with patch.object(EventLike.objects, 'filter', side_effect=flaky_like_filter):
                data = EventSerializer(self.event, context={'current_user': self.creator}).data

        self.assertEqual(data['checked_in_count'], 0)
        self.assertEqual(data['no_show_count'], 0)
        self.assertEqual(data['likes_count'], 0)
        self.assertFalse(data['is_liked'])


class GoogleAuthAPIViewTests(UnmanagedModelTablesMixin, TestCase):
    def setUp(self):
        self.client = Client()
        self.now = timezone.now()

    def create_user(self, email, name, *, google_sub=None):
        return AEMUser.objects.create(
            full_name=name,
            email=email,
            google_sub=google_sub,
            password_hash='not-used',
            role=AEMUser.Roles.STUDENT,
            is_active=True,
            last_seen_at=self.now,
            created_at=self.now,
            updated_at=self.now,
        )

    @patch('accounts.views.verify_google_id_token')
    def test_google_auth_creates_user_and_settings(self, mock_verify_google_id_token):
        mock_verify_google_id_token.return_value = {
            'sub': 'google-sub-123',
            'email': 'google.user@ajou.uz',
            'full_name': 'Google User',
            'profile_image_url': 'https://example.com/avatar.png',
        }

        response = self.client.post(
            reverse('google-auth'),
            data=json.dumps({'credential': 'token'}),
            content_type='application/json',
        )

        self.assertEqual(response.status_code, 200)
        created_user = AEMUser.objects.get(email='google.user@ajou.uz')
        self.assertEqual(created_user.google_sub, 'google-sub-123')
        self.assertTrue(created_user.password_hash)
        settings_row = UserSettings.objects.get(user=created_user)
        self.assertEqual(settings_row.profile_image_url, 'https://example.com/avatar.png')
        self.assertEqual(response.json()['user']['email'], 'google.user@ajou.uz')

    @patch('accounts.views.verify_google_id_token')
    def test_google_auth_links_existing_email_account(self, mock_verify_google_id_token):
        existing_user = self.create_user('existing@example.com', 'Existing Student')
        mock_verify_google_id_token.return_value = {
            'sub': 'google-linked-999',
            'email': 'existing@example.com',
            'full_name': 'Existing Student',
            'profile_image_url': None,
        }

        response = self.client.post(
            reverse('google-auth'),
            data=json.dumps({'credential': 'token'}),
            content_type='application/json',
        )

        self.assertEqual(response.status_code, 200)
        existing_user.refresh_from_db()
        self.assertEqual(existing_user.google_sub, 'google-linked-999')
        self.assertTrue(UserSettings.objects.filter(user=existing_user).exists())

    @patch('accounts.views.verify_google_id_token')
    def test_google_auth_returns_service_unavailable_when_provider_is_down(self, mock_verify_google_id_token):
        mock_verify_google_id_token.side_effect = GoogleTokenVerificationError(
            'Google sign-in is temporarily unavailable.',
            status_code=503,
        )

        response = self.client.post(
            reverse('google-auth'),
            data=json.dumps({'credential': 'token'}),
            content_type='application/json',
        )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.json()['detail'],
            'Google sign-in is temporarily unavailable.',
        )


class GoogleExactEmailTests(UnmanagedModelTablesMixin, TestCase):
    """Google sign-in opens an existing account only for exactly its address."""

    COLLATION = 'und-x-icu'

    def setUp(self):
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1 FROM pg_collation WHERE collname = %s', [self.COLLATION])
            if cursor.fetchone() is None:
                self.skipTest('This PostgreSQL has no Unicode collation to test with.')
            cursor.execute(f'ALTER TABLE users ALTER COLUMN email TYPE VARCHAR(254) COLLATE "{self.COLLATION}"')
        # Compare text by Unicode rules, as many hosted databases do by default.
        operators = patch.dict(connection.operators, iexact=f'= UPPER(%s COLLATE "{self.COLLATION}")')
        operators.start()
        self.addCleanup(operators.stop)

        now = timezone.now()
        self.user = AEMUser.objects.create(
            full_name='Student',
            email='Student.One@gmail.com',
            password_hash='not-used',
            role=AEMUser.Roles.STUDENT,
            is_active=True,
            last_seen_at=now,
            created_at=now,
            updated_at=now,
        )

    def sign_in(self, email, sub='google-sub-1'):
        profile = {'sub': sub, 'email': email, 'full_name': 'Google User', 'profile_image_url': None}
        with patch('accounts.views.verify_google_id_token', return_value=profile):
            return self.client.post(
                reverse('google-auth'),
                data=json.dumps({'credential': 'token'}),
                content_type='application/json',
            )

    def test_other_address_does_not_open_the_account(self):
        other = 'student.one@gma\u0131l.com'
        # The database takes the two addresses for the same one.
        self.assertTrue(AEMUser.objects.filter(email__iexact=other).exists())

        response = self.sign_in(other)

        self.assertEqual(response.status_code, 400)
        self.assertNotIn('auth_token', response.json())
        self.user.refresh_from_db()
        self.assertIsNone(self.user.google_sub)

    def test_letter_case_does_not_matter(self):
        response = self.sign_in('student.one@gmail.com')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['user']['id'], self.user.id)
        self.user.refresh_from_db()
        self.assertEqual(self.user.google_sub, 'google-sub-1')

    def test_changed_google_address_does_not_take_a_used_one(self):
        AEMUser.objects.filter(id=self.user.id).update(google_sub='google-sub-1')
        AEMUser.objects.create(full_name='Other', email='Other@gmail.com', password_hash='not-used')

        self.assertEqual(self.sign_in('other@gmail.com').status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, 'Student.One@gmail.com')

        self.assertEqual(self.sign_in('free@gmail.com').status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, 'free@gmail.com')


class AuthProvidersAPIViewTests(TestCase):
    def setUp(self):
        self.client = Client()

    def test_admin_address_may_call_the_api_with_cookies(self):
        response = self.client.get(reverse('auth-providers'), HTTP_ORIGIN='https://admin.eventajou.uz')
        self.assertEqual(response['Access-Control-Allow-Origin'], 'https://admin.eventajou.uz')
        self.assertEqual(response['Access-Control-Allow-Credentials'], 'true')

        response = self.client.get(reverse('auth-providers'), HTTP_ORIGIN='https://admin.eventajou.example')
        self.assertNotIn('Access-Control-Allow-Origin', response)

    @override_settings(AEM_GOOGLE_CLIENT_IDS=())
    def test_auth_providers_reports_google_disabled(self):
        response = self.client.get(reverse('auth-providers'))

        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()['google']['enabled'])

    @override_settings(AEM_GOOGLE_CLIENT_IDS=('client-id.apps.googleusercontent.com',))
    def test_auth_providers_reports_google_enabled(self):
        response = self.client.get(reverse('auth-providers'))

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()['google']['enabled'])


@override_settings(CRON_SECRET='test-cron-secret-1234567890')
class CronEndpointTests(TestCase):
    def test_rejects_missing_or_wrong_secret(self):
        for url in ('/api/cron/event-reminders/', '/api/cron/scheduled-broadcasts/'):
            self.assertEqual(self.client.get(url).status_code, 401)
            response = self.client.get(url, HTTP_AUTHORIZATION='Bearer wrong')
            self.assertEqual(response.status_code, 401)

    @override_settings(CRON_SECRET='')
    def test_rejects_when_secret_not_configured(self):
        response = self.client.get('/api/cron/event-reminders/', HTTP_AUTHORIZATION='Bearer ')
        self.assertEqual(response.status_code, 401)

    @patch('accounts.cron_views.dispatch_due_event_reminders', return_value=3)
    def test_event_reminders_runs_with_valid_secret(self, mocked):
        response = self.client.get(
            '/api/cron/event-reminders/',
            HTTP_AUTHORIZATION='Bearer test-cron-secret-1234567890',
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'sent_count': 3})
        mocked.assert_called_once_with(hours_ahead=24)

    @patch('accounts.cron_views.process_due_scheduled_broadcasts', return_value=2)
    def test_scheduled_broadcasts_runs_with_valid_secret(self, mocked):
        response = self.client.post(
            '/api/cron/scheduled-broadcasts/',
            HTTP_AUTHORIZATION='Bearer test-cron-secret-1234567890',
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'processed': 2})
        mocked.assert_called_once_with()


class WebSocketTokenAuthTests(UnmanagedModelTablesMixin, TestCase):
    required_models = (AEMUser,)

    def test_valid_token_resolves_user(self):
        from .ws_auth import resolve_token_user

        now = timezone.now()
        user = AEMUser.objects.create(
            full_name='Socket User',
            email='socket@example.com',
            password_hash='not-used',
            role=AEMUser.Roles.STUDENT,
            is_active=True,
            last_seen_at=now,
            created_at=now,
            updated_at=now,
        )
        resolved = resolve_token_user(issue_auth_token(user))
        self.assertFalse(resolved.is_anonymous)
        self.assertEqual(resolved.id, user.id)

    def test_invalid_token_is_anonymous(self):
        from .ws_auth import resolve_token_user

        self.assertTrue(resolve_token_user('garbage').is_anonymous)

    def test_middleware_reads_token_from_query_string(self):
        from asgiref.sync import async_to_sync

        from . import ws_auth

        captured = {}

        async def inner(scope, receive, send):
            captured['user'] = scope['user']

        async def fake_get_user(token):
            return f'user-for-{token}'

        with patch.object(ws_auth, '_get_user', fake_get_user):
            middleware = ws_auth.TokenAuthMiddleware(inner)
            async_to_sync(middleware)({'type': 'websocket', 'query_string': b'token=abc'}, None, None)
            self.assertEqual(captured['user'], 'user-for-abc')

            async_to_sync(middleware)({'type': 'websocket', 'query_string': b''}, None, None)
            self.assertTrue(captured['user'].is_anonymous)


class EventLifecycleRulesTests(UnmanagedModelTablesMixin, TestCase):
    required_models = (AEMUser, UserSettings, Event, Participation, EventLike, Notification)

    def setUp(self):
        self.client = Client()
        self.now = timezone.now()
        self.organizer = self.make_user('lead@example.com', 'Club Lead', AEMUser.Roles.ORGANIZER)
        self.student_a = self.make_user('a@example.com', 'Student A', AEMUser.Roles.STUDENT)
        self.student_b = self.make_user('b@example.com', 'Student B', AEMUser.Roles.STUDENT)
        self.event = Event.objects.create(
            creator=self.organizer,
            title='Chess tournament',
            description='Open to all levels.',
            category='sports',
            location='Suwon Hall',
            image_url='',
            event_date=timezone.localdate() + timedelta(days=3),
            start_time=time(14, 0),
            end_time=time(16, 0),
            moderation_status=Event.ModerationStatuses.APPROVED,
            capacity=1,
            created_at=self.now,
            updated_at=self.now,
        )
        Participation.objects.create(user=self.student_a, event=self.event, status=Participation.Statuses.JOINED)
        Participation.objects.create(user=self.student_b, event=self.event, status=Participation.Statuses.WAITLISTED)

    def make_user(self, email, name, role):
        return AEMUser.objects.create(
            full_name=name,
            email=email,
            password_hash='not-used',
            role=role,
            is_active=True,
            last_seen_at=self.now,
            created_at=self.now,
            updated_at=self.now,
        )

    def patch_event(self, data):
        return self.client.patch(
            f'/api/events/{self.event.id}/',
            data=json.dumps(data),
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {issue_auth_token(self.organizer)}',
        )

    def test_guest_can_open_upcoming_approved_event(self):
        response = self.client.get(f'/api/events/{self.event.id}/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['title'], 'Chess tournament')

    def test_guest_cannot_open_pending_event(self):
        Event.objects.filter(id=self.event.id).update(moderation_status=Event.ModerationStatuses.PENDING)
        response = self.client.get(f'/api/events/{self.event.id}/')
        self.assertEqual(response.status_code, 404)

    def test_content_edit_sends_approved_event_back_to_review(self):
        response = self.patch_event({'title': 'Totally different event'})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()['sent_back_to_review'])
        self.event.refresh_from_db()
        self.assertEqual(self.event.moderation_status, Event.ModerationStatuses.PENDING)

    def test_schedule_edit_notifies_attendees_and_stays_approved(self):
        response = self.patch_event({'location': 'Main Auditorium'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['attendees_notified'], 2)
        self.event.refresh_from_db()
        self.assertEqual(self.event.moderation_status, Event.ModerationStatuses.APPROVED)
        self.assertEqual(
            Notification.objects.filter(notification_type=Notification.Types.EVENT_UPDATED).count(),
            2,
        )

    def test_raising_capacity_promotes_waitlist(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.patch_event({'capacity': 2})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['promoted_from_waitlist'], 1)
        self.assertEqual(
            Participation.objects.get(user=self.student_b, event=self.event).status,
            Participation.Statuses.JOINED,
        )

    def test_moving_event_into_the_past_is_rejected(self):
        response = self.patch_event({'event_date': (timezone.localdate() - timedelta(days=1)).isoformat()})
        self.assertEqual(response.status_code, 400)
        self.assertIn('event_date', response.json())

    def test_deleting_event_notifies_attendees(self):
        response = self.client.delete(
            f'/api/events/{self.event.id}/',
            HTTP_AUTHORIZATION=f'Bearer {issue_auth_token(self.organizer)}',
        )
        self.assertEqual(response.status_code, 200)
        cancelled = Notification.objects.filter(notification_type=Notification.Types.EVENT_CANCELLED)
        self.assertEqual(cancelled.count(), 2)
        self.assertTrue(all(n.event_id is None for n in cancelled))

    def test_editing_rejected_event_resubmits_it(self):
        Event.objects.filter(id=self.event.id).update(
            moderation_status=Event.ModerationStatuses.REJECTED,
            rejection_reason='Please add a room number.',
        )
        response = self.patch_event({'location': 'Room 301, Main building'})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()['sent_back_to_review'])
        self.event.refresh_from_db()
        self.assertEqual(self.event.moderation_status, Event.ModerationStatuses.PENDING)
        self.assertIsNone(self.event.rejection_reason)

    def test_rejection_reason_visible_only_to_organizer(self):
        Event.objects.filter(id=self.event.id).update(
            moderation_status=Event.ModerationStatuses.REJECTED,
            rejection_reason='Please add a room number.',
        )
        organizer_response = self.client.get(
            '/api/events/?scope=organizer',
            HTTP_AUTHORIZATION=f'Bearer {issue_auth_token(self.organizer)}',
        )
        self.assertEqual(organizer_response.status_code, 200)
        payload = organizer_response.json()
        rows = payload['results'] if isinstance(payload, dict) else payload
        self.assertEqual(rows[0]['rejection_reason'], 'Please add a room number.')

        other_response = self.client.get(
            f'/api/events/{self.event.id}/',
            HTTP_AUTHORIZATION=f'Bearer {issue_auth_token(self.student_b)}',
        )
        if other_response.status_code == 200:
            self.assertIsNone(other_response.json()['rejection_reason'])


@override_settings(
    AEM_ALLOWED_EMAIL_DOMAINS=('ajou.uz',),
    AEM_OWNER_EMAILS=('owner@ajou.uz', 'owner@gmail.com'),
)
class UniversityEmailSignUpTests(UnmanagedModelTablesMixin, TestCase):
    required_models = (AEMUser, UserSettings, Event, Participation, EventLike, Notification)

    def setUp(self):
        self.client = Client()

    def sign_up(self, email):
        return self.client.post(
            reverse('signup'),
            data=json.dumps({'full_name': 'New Student', 'email': email, 'password': 'StrongPass123'}),
            content_type='application/json',
        )

    def test_university_email_can_sign_up(self):
        response = self.sign_up('202300001@ajou.uz')
        self.assertIn(response.status_code, (200, 201))
        self.assertTrue(AEMUser.objects.filter(email='202300001@ajou.uz').exists())

    def test_other_email_is_rejected(self):
        response = self.sign_up('someone@gmail.com')
        self.assertEqual(response.status_code, 400)
        self.assertIn('@ajou.uz', json.dumps(response.json()))
        self.assertFalse(AEMUser.objects.filter(email='someone@gmail.com').exists())

    def test_lookalike_domain_is_rejected(self):
        self.assertEqual(self.sign_up('someone@notajou.uz').status_code, 400)

    def test_owner_email_cannot_sign_up_with_password(self):
        for email in ('owner@gmail.com', 'OWNER@ajou.uz'):
            response = self.sign_up(email)
            self.assertEqual(response.status_code, 400)
            self.assertIn('Google', json.dumps(response.json()))
        self.assertFalse(AEMUser.objects.filter(email__in=('owner@gmail.com', 'owner@ajou.uz')).exists())

    @patch('accounts.views.verify_google_id_token')
    def test_owner_email_signs_up_with_google_and_becomes_admin(self, mock_verify):
        mock_verify.return_value = {
            'sub': 'google-sub-owner',
            'email': 'owner@gmail.com',
            'full_name': 'Owner',
            'profile_image_url': None,
        }
        response = self.client.post(
            reverse('google-auth'),
            data=json.dumps({'credential': 'token'}),
            content_type='application/json',
        )
        self.assertIn(response.status_code, (200, 201))
        self.assertEqual(AEMUser.objects.get(email='owner@gmail.com').role, AEMUser.Roles.ADMIN)

    @patch('accounts.views.verify_google_id_token')
    def test_google_sign_up_with_other_email_is_rejected(self, mock_verify):
        mock_verify.return_value = {
            'sub': 'google-sub-gmail',
            'email': 'someone@gmail.com',
            'full_name': 'Someone',
            'profile_image_url': None,
        }
        response = self.client.post(
            reverse('google-auth'),
            data=json.dumps({'credential': 'token'}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(AEMUser.objects.filter(email='someone@gmail.com').exists())

    @patch('accounts.views.verify_google_id_token')
    def test_existing_non_university_account_can_still_sign_in_with_google(self, mock_verify):
        now = timezone.now()
        AEMUser.objects.create(
            full_name='Early User',
            email='early@gmail.com',
            password_hash='not-used',
            role=AEMUser.Roles.STUDENT,
            is_active=True,
            last_seen_at=now,
            created_at=now,
            updated_at=now,
        )
        mock_verify.return_value = {
            'sub': 'google-sub-early',
            'email': 'early@gmail.com',
            'full_name': 'Early User',
            'profile_image_url': None,
        }
        response = self.client.post(
            reverse('google-auth'),
            data=json.dumps({'credential': 'token'}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 200)

    def test_providers_endpoint_reports_allowed_domains(self):
        response = self.client.get(reverse('auth-providers'))
        self.assertEqual(response.json()['allowed_email_domains'], ['ajou.uz'])

    @override_settings(AEM_ALLOWED_EMAIL_DOMAINS=('gmail.com', 'ajou.uz'))
    def test_gmail_and_university_addresses_can_sign_up_when_both_are_allowed(self):
        for email in ('someone@gmail.com', '202300002@ajou.uz'):
            self.assertIn(self.sign_up(email).status_code, (200, 201), email)
        for email in ('someone@mail.example', 'someone@notgmail.com'):
            response = self.sign_up(email)
            self.assertEqual(response.status_code, 400, email)
            self.assertIn('@gmail.com or @ajou.uz', json.dumps(response.json()))

    @override_settings(AEM_ALLOWED_EMAIL_DOMAINS=('gmail.com', 'ajou.uz'))
    @patch('accounts.views.verify_google_id_token')
    def test_new_gmail_account_can_sign_in_with_google(self, mock_verify):
        mock_verify.return_value = {
            'sub': 'google-sub-new-gmail',
            'email': 'new.student@gmail.com',
            'full_name': 'New Student',
            'profile_image_url': None,
        }
        response = self.client.post(
            reverse('google-auth'),
            data=json.dumps({'credential': 'token'}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 200)
        user = AEMUser.objects.get(email='new.student@gmail.com')
        self.assertEqual(user.role, AEMUser.Roles.STUDENT)

    def test_owner_cannot_be_demoted_or_deactivated_by_another_admin(self):
        now = timezone.now()
        common = dict(password_hash='not-used', is_active=True, last_seen_at=now, created_at=now, updated_at=now)
        owner = AEMUser.objects.create(full_name='Owner', email='owner@ajou.uz', role=AEMUser.Roles.STUDENT, **common)
        other_admin = AEMUser.objects.create(full_name='Admin', email='admin@ajou.uz', role=AEMUser.Roles.ADMIN, **common)
        owner.refresh_from_db()
        self.assertEqual(owner.role, AEMUser.Roles.ADMIN)

        for change in ({'role': AEMUser.Roles.STUDENT}, {'is_active': False}):
            serializer = AdminUserUpdateSerializer(instance=owner, data=change, context={'current_user': other_admin})
            self.assertTrue(serializer.is_valid(), serializer.errors)
            with self.assertRaises(ValidationError):
                serializer.save()
        owner.refresh_from_db()
        self.assertEqual(owner.role, AEMUser.Roles.ADMIN)
        self.assertTrue(owner.is_active)


@override_settings(
    AEM_SUPABASE_URL='https://example.supabase.co',
    AEM_SUPABASE_SERVICE_KEY='test-service-key',
    AEM_STORAGE_BUCKET='event-images',
)
class ImageUploadAPIViewTests(UnmanagedModelTablesMixin, TestCase):
    def setUp(self):
        self.client = Client()
        now = timezone.now()
        self.user = AEMUser.objects.create(
            full_name='Uploader',
            email='uploader@ajou.uz',
            password_hash='not-used',
            role=AEMUser.Roles.STUDENT,
            is_active=True,
            last_seen_at=now,
            created_at=now,
            updated_at=now,
        )

    def post(self, data, authed=True):
        headers = {'HTTP_AUTHORIZATION': f'Bearer {issue_auth_token(self.user)}'} if authed else {}
        return self.client.post(
            reverse('image-upload'),
            data=json.dumps(data),
            content_type='application/json',
            **headers,
        )

    def test_requires_sign_in(self):
        response = self.post({'kind': 'event', 'content_type': 'image/png', 'size': 100}, authed=False)
        self.assertEqual(response.status_code, 401)

    def test_rejects_non_image_and_large_files(self):
        self.assertEqual(self.post({'kind': 'event', 'content_type': 'application/pdf', 'size': 100}).status_code, 400)
        self.assertEqual(self.post({'kind': 'event', 'content_type': 'image/png', 'size': 6 * 1024 * 1024}).status_code, 400)
        self.assertEqual(self.post({'kind': 'other', 'content_type': 'image/png', 'size': 100}).status_code, 400)

    @override_settings(AEM_SUPABASE_SERVICE_KEY='')
    def test_reports_unconfigured_storage(self):
        response = self.post({'kind': 'event', 'content_type': 'image/png', 'size': 100})
        self.assertEqual(response.status_code, 503)

    @patch('accounts.image_uploads._request_signed_upload')
    def test_returns_signed_and_public_urls(self, mock_sign):
        mock_sign.return_value = 'https://example.supabase.co/storage/v1/object/upload/sign/event-images/x?token=t'
        response = self.post({'kind': 'event', 'content_type': 'image/jpeg', 'size': 2048})
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body['upload_url'], mock_sign.return_value)
        self.assertTrue(body['public_url'].startswith(
            f'https://example.supabase.co/storage/v1/object/public/event-images/event/{self.user.id}/'
        ))
        self.assertTrue(body['public_url'].endswith('.jpg'))
        object_path = mock_sign.call_args.args[0]
        self.assertTrue(object_path.startswith(f'event/{self.user.id}/'))
