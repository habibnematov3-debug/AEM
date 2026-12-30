import json
import re
from datetime import time, timedelta
from io import StringIO
from unittest.mock import MagicMock, patch

from django.contrib.auth.hashers import MD5PasswordHasher
from django.core import mail, signing
from django.core.cache import cache
from django.core.management import call_command
from django.db import connection
from django.db import ProgrammingError
from django.test import Client, TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .auth_tokens import AUTH_TOKEN_SALT, issue_auth_token
from .core_schema import ensure_core_schema
from .google_auth import GoogleTokenVerificationError
from .models import (
    AdminAuditLog,
    AEMUser,
    AuthRateLimit,
    BroadcastMessage,
    EmailCode,
    Event,
    EventLike,
    GroupCurator,
    GroupPost,
    GroupPostAudience,
    GroupPostFile,
    MessageDelivery,
    Notification,
    Participation,
    UserSettings,
)
from .participation_ops import calculate_no_show_count
from .serializers import AdminUserUpdateSerializer, EventSerializer


class AttendanceMetricsTests(TestCase):
    def test_calculate_no_show_count(self):
        self.assertEqual(calculate_no_show_count(5, 3), 2)
        self.assertEqual(calculate_no_show_count(2, 2), 0)
        self.assertEqual(calculate_no_show_count(1, 4), 0)


CABINET_MODELS = (GroupCurator, GroupPost, GroupPostAudience, GroupPostFile)


class UnmanagedModelTablesMixin:
    required_models = (AEMUser, UserSettings, Event, Participation, EventLike)

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        existing_tables = set(connection.introspection.table_names())
        cls._created_models = []

        with connection.schema_editor() as schema_editor:
            # Users and events are always linked to the cabinets' tables.
            for model in dict.fromkeys((*cls.required_models, Event, *CABINET_MODELS)):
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
        self.assertIn('ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ NULL', executed_sql)
        self.assertIn('CREATE TABLE IF NOT EXISTS email_codes', executed_sql)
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

    @patch('accounts.cron_views.refresh_timetables')
    @patch('accounts.cron_views.dispatch_due_event_reminders', return_value=3)
    def test_event_reminders_runs_with_valid_secret(self, mocked, _refresh):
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
    AEM_EMAIL_ENABLED=True,
    AEM_ALLOWED_EMAIL_DOMAINS=('ajou.uz',),
    AEM_OWNER_EMAILS=('owner@ajou.uz', 'owner@gmail.com'),
)
class UniversityEmailSignUpTests(UnmanagedModelTablesMixin, TestCase):
    required_models = (
        AEMUser,
        UserSettings,
        Event,
        Participation,
        EventLike,
        Notification,
        EmailCode,
        AuthRateLimit,
    )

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
        self.assertEqual(response.status_code, 202)
        self.assertEqual(mail.outbox[0].to, ['202300001@ajou.uz'])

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
            self.assertEqual(self.sign_up(email).status_code, 202, email)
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


@override_settings(
    AEM_EMAIL_ENABLED=True,
    AEM_ALLOWED_EMAIL_DOMAINS=('gmail.com', 'ajou.uz'),
    AEM_OWNER_EMAILS=('owner@ajou.uz',),
    AEM_AUTH_EMAILS_PER_IP_PER_HOUR=100,
    PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'],
)
class AuthFlowTestCase(UnmanagedModelTablesMixin, TestCase):
    required_models = (
        AEMUser,
        UserSettings,
        Event,
        Participation,
        EventLike,
        Notification,
        EmailCode,
        AuthRateLimit,
    )
    PASSWORD = 'StrongPass123'

    def post(self, name, data, client=None, **extra):
        return (client or self.client).post(
            reverse(name),
            data=json.dumps(data),
            content_type='application/json',
            **extra,
        )

    def make_user(self, email='student@gmail.com', *, password=PASSWORD, verified=False, **fields):
        now = timezone.now()
        user = AEMUser(
            full_name='Student',
            email=email,
            role=AEMUser.Roles.STUDENT,
            email_verified_at=now if verified else None,
            last_seen_at=now,
            created_at=now,
            updated_at=now,
            **fields,
        )
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save()
        return user

    def sign_up(self, email='new@gmail.com', *, password=PASSWORD, **extra):
        return self.post('signup', {'full_name': 'New Student', 'email': email, 'password': password}, **extra)

    def confirm(self, response, code, **data):
        name = 'password-reset-confirm' if 'password' in data else 'signup-confirm'
        return self.post(name, {'verification_id': response.json()['verification_id'], 'code': code, **data})

    def log_in(self, email, password, client=None):
        return self.post('login', {'email': email, 'password': password}, client=client)

    def google_sign_in(self, email, sub='google-sub-owner'):
        profile = {'sub': sub, 'email': email, 'full_name': 'Mailbox Owner', 'profile_image_url': None}
        with patch('accounts.views.verify_google_id_token', return_value=profile):
            return self.post('google-auth', {'credential': 'token'}, client=Client())

    def token_status(self, token):
        return Client().get(reverse('current-user'), HTTP_AUTHORIZATION=f'Bearer {token}').status_code

    def mailed_code(self, index=-1):
        return re.search(r'\b\d{6}\b', mail.outbox[index].subject).group()

    def wrong_code(self):
        return '000000' if self.mailed_code() != '000000' else '111111'


class SignUpConfirmationTests(AuthFlowTestCase):
    def test_account_and_session_start_only_after_the_code(self):
        response = self.sign_up()

        self.assertEqual(response.status_code, 202)
        self.assertNotIn('auth_token', response.json())
        self.assertFalse(AEMUser.objects.filter(email='new@gmail.com').exists())
        self.assertEqual(self.client.get(reverse('current-user')).status_code, 401)
        self.assertEqual(self.log_in('new@gmail.com', self.PASSWORD).status_code, 400)

        confirmed = self.confirm(response, self.mailed_code())

        self.assertEqual(confirmed.status_code, 201)
        self.assertEqual(self.token_status(confirmed.json()['auth_token']), 200)
        self.assertEqual(self.client.get(reverse('current-user')).status_code, 200)
        user = AEMUser.objects.get(email='new@gmail.com')
        self.assertIsNotNone(user.email_verified_at)
        self.assertTrue(UserSettings.objects.filter(user=user).exists())
        self.assertEqual(self.log_in('new@gmail.com', self.PASSWORD).status_code, 200)

    def test_code_works_once_and_nothing_pending_is_kept(self):
        response = self.sign_up()
        code = self.mailed_code()
        self.assertEqual(self.confirm(response, code).status_code, 201)

        again = self.confirm(response, code)

        self.assertEqual((again.status_code, again.json()['code']), (400, 'code_expired'))
        self.assertFalse(EmailCode.objects.exists())

    def test_code_pasted_with_a_space_is_accepted(self):
        response = self.sign_up()
        code = self.mailed_code()
        self.assertEqual(self.confirm(response, f' {code[:3]} {code[3:]} ').status_code, 201)

    def test_five_wrong_codes_end_the_code_and_a_new_one_works(self):
        response = self.sign_up()
        old_code = self.mailed_code()
        answers = [self.confirm(response, self.wrong_code()).json()['code'] for _ in range(5)]
        self.assertEqual(answers, ['code_invalid'] * 4 + ['code_expired'])
        self.assertEqual(self.confirm(response, old_code).json()['code'], 'code_expired')

        resent = self.post('signup-resend', {'verification_id': response.json()['verification_id']})

        self.assertEqual(resent.status_code, 202)
        self.assertEqual(self.confirm(resent, self.mailed_code()).status_code, 201)

    def test_code_stops_working_after_fifteen_minutes(self):
        response = self.sign_up()
        EmailCode.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.confirm(response, self.mailed_code()).json()['code'], 'code_expired')

    def test_day_old_request_cannot_be_resent(self):
        response = self.sign_up()
        EmailCode.objects.update(created_at=timezone.now() - timedelta(days=1, seconds=1))
        resent = self.post('signup-resend', {'verification_id': response.json()['verification_id']})
        self.assertEqual((resent.status_code, resent.json()['code']), (400, 'request_expired'))

    def test_existing_address_gets_the_same_answer_and_only_the_email_tells(self):
        user = self.make_user('taken@gmail.com')
        new = self.sign_up('free@gmail.com')
        taken = self.sign_up('taken@gmail.com', password='Different456')

        self.assertEqual(taken.status_code, new.status_code)
        self.assertEqual(taken.json().keys(), new.json().keys())
        self.assertIsNone(re.search(r'\d{6}', mail.outbox[-1].subject + mail.outbox[-1].body))
        self.assertIn('already', mail.outbox[-1].subject)
        self.assertEqual(self.confirm(taken, '000000').json()['code'], 'code_invalid')
        user.refresh_from_db()
        self.assertTrue(user.check_password(self.PASSWORD))

    def test_code_of_a_strangers_sign_up_does_not_confirm_mine(self):
        strangers = self.sign_up('victim@gmail.com', password='StrangerPass1')
        strangers_code = self.mailed_code()
        mine = self.sign_up('victim@gmail.com', password='MyOwnPass123')
        my_code = self.mailed_code()
        if strangers_code != my_code:
            self.assertEqual(self.confirm(mine, strangers_code).json()['code'], 'code_invalid')

        self.assertEqual(self.confirm(mine, my_code).status_code, 201)

        self.assertEqual(self.confirm(strangers, strangers_code).json()['code'], 'account_exists')
        self.assertEqual(self.log_in('victim@gmail.com', 'StrangerPass1').status_code, 400)
        self.assertEqual(self.log_in('victim@gmail.com', 'MyOwnPass123').status_code, 200)

    def test_nothing_starts_when_email_is_off_or_failing(self):
        with override_settings(AEM_EMAIL_ENABLED=False):
            response = self.sign_up()
            self.assertEqual((response.status_code, response.json()['code']), (503, 'email_unavailable'))
            self.assertFalse(self.client.get(reverse('auth-providers')).json()['email_codes'])
        with patch('accounts.notifications.send_mail', side_effect=OSError('smtp down')):
            self.assertEqual(self.sign_up().status_code, 503)
        self.assertFalse(AEMUser.objects.exists())

    def test_sign_up_emails_are_limited_per_mailbox(self):
        for _ in range(5):
            self.assertEqual(self.sign_up('busy@gmail.com').status_code, 202)

        blocked = self.sign_up('BUSY@gmail.com')

        self.assertEqual((blocked.status_code, blocked.json()['code']), (429, 'rate_limited'))
        self.assertGreater(blocked.json()['retry_after'], 0)
        self.assertEqual(len(mail.outbox), 5)
        self.assertEqual(self.sign_up('other@gmail.com').status_code, 202)

        AuthRateLimit.objects.update(window_started_at=timezone.now() - timedelta(hours=1, seconds=1))
        self.assertEqual(self.sign_up('busy@gmail.com').status_code, 202)

    def test_resending_counts_towards_the_limit(self):
        response = self.sign_up()
        data = {'verification_id': response.json()['verification_id']}
        statuses = [self.post('signup-resend', data).status_code for _ in range(5)]
        self.assertEqual(statuses, [202, 202, 202, 202, 429])

    @override_settings(AEM_AUTH_EMAILS_PER_IP_PER_HOUR=2, IS_HOSTED=True)
    def test_emails_are_limited_per_network(self):
        def from_ip(email, ip):
            return self.sign_up(email, HTTP_X_FORWARDED_FOR=ip).status_code

        self.assertEqual(from_ip('a@gmail.com', '203.0.113.7'), 202)
        self.assertEqual(from_ip('b@gmail.com', '203.0.113.7'), 202)
        self.assertEqual(from_ip('c@gmail.com', '203.0.113.7'), 429)
        self.assertEqual(from_ip('c@gmail.com', '203.0.113.8'), 202)
        # Addresses of one IPv6 subscriber count together.
        statuses = [from_ip(f'v6-{n}@gmail.com', f'2001:db8:1:2::{n}') for n in range(1, 4)]
        self.assertEqual(statuses, [202, 202, 429])

    def test_email_and_account_use_the_visitors_language(self):
        response = self.post(
            'signup',
            {'full_name': 'Yangi Talaba', 'email': 'uz@gmail.com', 'password': self.PASSWORD, 'language_code': 'uz'},
        )
        self.assertIn('kodingiz', mail.outbox[-1].subject)
        # Text typed by the requester must not reach someone else's mailbox.
        self.assertNotIn('Yangi Talaba', mail.outbox[-1].body)
        self.assertEqual(
            self.confirm(response, self.mailed_code()).json()['user']['settings']['language_code'],
            'uz',
        )


class AccountTakeoverTests(AuthFlowTestCase):
    def assert_stranger_is_out(self, user, token, strangers_client):
        self.assertEqual(self.log_in(user.email, self.PASSWORD, client=Client()).status_code, 400)
        self.assertEqual(self.token_status(token), 401)
        self.assertEqual(strangers_client.get(reverse('current-user')).status_code, 401)

        from .ws_auth import resolve_token_user

        self.assertTrue(resolve_token_user(token).is_anonymous)

    def test_google_sign_in_ends_a_strangers_password_and_sessions(self):
        user = self.make_user('victim@gmail.com')
        strangers_client = Client()
        token = self.log_in(user.email, self.PASSWORD, client=strangers_client).json()['auth_token']
        self.assertEqual(self.token_status(token), 200)
        self.assertEqual(strangers_client.get(reverse('current-user')).status_code, 200)

        response = self.google_sign_in('victim@gmail.com')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['user']['id'], user.id)
        self.assertEqual(self.token_status(response.json()['auth_token']), 200)
        self.assert_stranger_is_out(user, token, strangers_client)
        user.refresh_from_db()
        self.assertIsNotNone(user.email_verified_at)
        # The next Google sign-in ends nothing.
        self.assertEqual(self.google_sign_in('victim@gmail.com').status_code, 200)
        self.assertEqual(self.token_status(response.json()['auth_token']), 200)

    def test_account_linked_to_google_before_the_guard_is_cleaned_too(self):
        user = self.make_user('victim@gmail.com', google_sub='google-sub-owner')
        strangers_client = Client()
        token = self.log_in(user.email, self.PASSWORD, client=strangers_client).json()['auth_token']

        self.assertEqual(self.google_sign_in('victim@gmail.com').status_code, 200)

        self.assert_stranger_is_out(user, token, strangers_client)

    def test_password_reset_ends_a_strangers_password_and_sessions(self):
        user = self.make_user('victim@gmail.com')
        strangers_client = Client()
        token = self.log_in(user.email, self.PASSWORD, client=strangers_client).json()['auth_token']

        request = self.post('password-reset', {'email': user.email})
        self.assertEqual(self.confirm(request, self.mailed_code(), password='OwnersPass456').status_code, 200)

        self.assert_stranger_is_out(user, token, strangers_client)

    def test_open_live_connection_is_closed(self):
        self.make_user('victim@gmail.com')
        with patch('accounts.account_security._close_live_connections') as close:
            with self.captureOnCommitCallbacks(execute=True):
                self.google_sign_in('victim@gmail.com')
        close.assert_called_once()

    def test_confirmed_account_keeps_its_password_after_google(self):
        request = self.sign_up('mine@gmail.com')
        token = self.confirm(request, self.mailed_code()).json()['auth_token']

        self.assertEqual(self.google_sign_in('mine@gmail.com').status_code, 200)

        self.assertEqual(self.token_status(token), 200)
        self.assertEqual(self.log_in('mine@gmail.com', self.PASSWORD).status_code, 200)

    def test_accounts_from_before_confirmation_are_not_locked_out(self):
        user = self.make_user('early@ajou.uz')
        old_token = signing.dumps({'user_id': user.id}, salt=AUTH_TOKEN_SALT, compress=True)

        self.assertEqual(self.token_status(old_token), 200)
        self.assertEqual(self.log_in(user.email, self.PASSWORD).status_code, 200)

    def test_google_only_account_stays_signed_in(self):
        user = self.make_user('google@gmail.com', password=None, google_sub='google-sub-owner')
        token = issue_auth_token(user)

        self.assertEqual(self.google_sign_in('google@gmail.com').status_code, 200)

        self.assertEqual(self.token_status(token), 200)
        user.refresh_from_db()
        self.assertIsNotNone(user.email_verified_at)

    def test_password_set_by_make_admin_survives_google(self):
        user = self.make_user('admin@gmail.com')
        token = issue_auth_token(user)
        call_command('make_admin', user.email, password='OperatorPass789', stdout=StringIO())

        self.assertEqual(self.token_status(token), 401)
        self.assertEqual(self.google_sign_in('admin@gmail.com').status_code, 200)
        self.assertEqual(self.log_in(user.email, 'OperatorPass789').status_code, 200)


class LookalikeEmailTests(AuthFlowTestCase):
    """``gma\u0131l.com`` (dotless i) is a domain a stranger can own.

    Many databases uppercase that letter to a plain ``I``, so a search that
    ignores case finds the account of the real gmail.com address.
    """

    VICTIM = 'victim@gmail.com'
    LOOKALIKE = 'victim@gma\u0131l.com'
    COLLATION = 'und-x-icu'

    def setUp(self):
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1 FROM pg_collation WHERE collname = %s', [self.COLLATION])
            if cursor.fetchone() is None:
                self.skipTest('This PostgreSQL has no Unicode collation to test with.')
            cursor.execute(f'ALTER TABLE users ALTER COLUMN email TYPE VARCHAR(254) COLLATE "{self.COLLATION}"')
        # Column and search text both follow Unicode, as on a server whose default
        # collation does.
        operators = patch.dict(connection.operators, iexact=f'= UPPER(%s COLLATE "{self.COLLATION}")')
        operators.start()
        self.addCleanup(operators.stop)
        self.user = self.make_user(self.VICTIM, verified=True)
        # The database really does confuse the two here.
        self.assertTrue(AEMUser.objects.filter(email__iexact=self.LOOKALIKE).exists())

    def test_reset_for_a_lookalike_address_gets_no_code(self):
        response = self.post('password-reset', {'email': self.LOOKALIKE})

        self.assertEqual(response.status_code, 202)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIsNone(re.search(r'\d{6}', mail.outbox[0].subject + mail.outbox[0].body))

    def test_reset_for_a_lookalike_address_cannot_change_the_password(self):
        with patch('accounts.email_codes._new_code', return_value='123456'):
            request = self.post('password-reset', {'email': self.LOOKALIKE})

        response = self.confirm(request, '123456', password='StrangerPass456')

        self.assertEqual(response.json().get('code'), 'code_invalid')
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(self.PASSWORD))

    def test_google_account_with_a_lookalike_address_is_not_linked(self):
        response = self.google_sign_in(self.LOOKALIKE, sub='google-sub-stranger')

        self.assertEqual(response.status_code, 400)
        self.user.refresh_from_db()
        self.assertIsNone(self.user.google_sub)

    def test_lookalike_address_with_the_right_password_does_not_sign_in(self):
        response = self.log_in(self.LOOKALIKE, self.PASSWORD)

        self.assertEqual((response.status_code, response.json().get('code')), (400, 'wrong_password'))
        self.assertNotIn('auth_token', response.json())
        self.assertEqual(self.log_in('Victim@Gmail.com', self.PASSWORD).status_code, 200)

    def test_real_address_still_works_in_any_letter_case(self):
        request = self.post('password-reset', {'email': 'Victim@Gmail.com'})
        self.assertEqual(mail.outbox[-1].to, [self.VICTIM])
        self.assertEqual(self.confirm(request, self.mailed_code(), password='BrandNewPass456').status_code, 200)

        AEMUser.objects.filter(id=self.user.id).update(email='Victim@Gmail.com')
        response = self.google_sign_in(self.VICTIM)
        self.assertEqual(response.json()['user']['id'], self.user.id)


class PasswordResetTests(AuthFlowTestCase):
    NEW_PASSWORD = 'BrandNewPass456'

    def test_answer_does_not_reveal_whether_an_account_exists(self):
        self.make_user('known@gmail.com')
        known = self.post('password-reset', {'email': 'known@gmail.com'})
        unknown = self.post('password-reset', {'email': 'unknown@gmail.com'})

        self.assertEqual((known.status_code, unknown.status_code), (202, 202))
        self.assertEqual(known.json().keys(), unknown.json().keys())
        self.assertEqual(known.json()['message'], unknown.json()['message'])
        # Both send one email, so the time to answer is the same as well.
        self.assertEqual([message.to for message in mail.outbox], [['known@gmail.com'], ['unknown@gmail.com']])
        self.assertIsNone(re.search(r'\d{6}', mail.outbox[1].subject + mail.outbox[1].body))
        self.assertEqual(
            self.confirm(known, self.wrong_code_for(0), password=self.NEW_PASSWORD).json(),
            self.confirm(unknown, '000000', password=self.NEW_PASSWORD).json(),
        )

    def wrong_code_for(self, index):
        return '000000' if self.mailed_code(index) != '000000' else '111111'

    def test_limit_is_the_same_with_and_without_an_account(self):
        self.make_user('known@gmail.com')
        for email in ('known@gmail.com', 'unknown@gmail.com'):
            statuses = [self.post('password-reset', {'email': email}).status_code for _ in range(6)]
            self.assertEqual(statuses, [202] * 5 + [429], email)

    def test_new_password_signs_in_and_ends_other_sessions(self):
        user = self.make_user('student@gmail.com', verified=True)
        old_token = issue_auth_token(user)
        request = self.post('password-reset', {'email': 'Student@gmail.com'})

        response = self.confirm(request, self.mailed_code(), password=self.NEW_PASSWORD)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.token_status(response.json()['auth_token']), 200)
        self.assertEqual(self.token_status(old_token), 401)
        self.assertEqual(self.log_in(user.email, self.PASSWORD).status_code, 400)
        self.assertEqual(self.log_in(user.email, self.NEW_PASSWORD).status_code, 200)

    def test_google_account_can_add_a_password_and_keep_it(self):
        user = self.make_user('google@gmail.com', password=None, google_sub='google-sub-owner')
        request = self.post('password-reset', {'email': user.email})
        self.confirm(request, self.mailed_code(), password=self.NEW_PASSWORD)

        self.assertEqual(self.google_sign_in(user.email).status_code, 200)

        self.assertEqual(self.log_in(user.email, self.NEW_PASSWORD).status_code, 200)

    def test_weak_password_does_not_use_up_the_code(self):
        self.make_user('student@gmail.com')
        request = self.post('password-reset', {'email': 'student@gmail.com'})
        for _ in range(6):
            weak = self.confirm(request, self.mailed_code(), password='password')
            self.assertEqual(weak.status_code, 400)
            self.assertIn('password', weak.json())

        self.assertEqual(self.confirm(request, self.mailed_code(), password=self.NEW_PASSWORD).status_code, 200)

    def test_guessing_ends_the_code(self):
        user = self.make_user('student@gmail.com')
        request = self.post('password-reset', {'email': user.email})
        for _ in range(5):
            self.confirm(request, self.wrong_code(), password=self.NEW_PASSWORD)

        response = self.confirm(request, self.mailed_code(), password=self.NEW_PASSWORD)

        self.assertEqual(response.json()['code'], 'code_expired')
        user.refresh_from_db()
        self.assertTrue(user.check_password(self.PASSWORD))

    def test_older_reset_codes_end_after_the_change(self):
        self.make_user('student@gmail.com')
        first = self.post('password-reset', {'email': 'student@gmail.com'})
        second = self.post('password-reset', {'email': 'student@gmail.com'})
        self.assertEqual(self.confirm(second, self.mailed_code(1), password=self.NEW_PASSWORD).status_code, 200)

        response = self.confirm(first, self.mailed_code(0), password='AnotherPass789')

        self.assertEqual(response.json()['code'], 'code_expired')

    def test_deactivated_account_stays_closed(self):
        user = self.make_user('closed@gmail.com', is_active=False)
        request = self.post('password-reset', {'email': user.email})

        response = self.confirm(request, self.mailed_code(), password=self.NEW_PASSWORD)

        self.assertEqual((response.status_code, response.json()['code']), (403, 'account_inactive'))
        user.refresh_from_db()
        self.assertTrue(user.check_password(self.PASSWORD))

    def test_reset_code_cannot_confirm_a_sign_up(self):
        self.make_user('student@gmail.com')
        request = self.post('password-reset', {'email': 'student@gmail.com'})
        self.assertEqual(self.confirm(request, self.mailed_code()).json()['code'], 'code_expired')


class PasswordGuessLimitTests(AuthFlowTestCase):
    WRONG = 'WrongPass999'

    def guess(self, email, times=1, password=WRONG, **extra):
        return [self.post('login', {'email': email, 'password': password}, **extra) for _ in range(times)]

    def statuses(self, *args, **kwargs):
        return [response.status_code for response in self.guess(*args, **kwargs)]

    def test_answers_are_the_same_with_and_without_an_account(self):
        self.make_user('known@gmail.com')
        self.make_user('google@gmail.com', password=None, google_sub='google-sub-owner')
        for email in ('known@gmail.com', 'google@gmail.com', 'unknown@gmail.com'):
            answers = self.guess(email, 11)

            self.assertEqual([answer.status_code for answer in answers], [400] * 10 + [429], email)
            for answer in answers[:10]:
                self.assertEqual(
                    answer.json(),
                    {'detail': 'Invalid email or password.', 'code': 'wrong_password'},
                )
            blocked = answers[10].json()
            self.assertEqual(blocked.keys(), {'detail', 'code', 'retry_after'})
            self.assertEqual(blocked['code'], 'rate_limited')
            self.assertTrue(0 < blocked['retry_after'] <= 15 * 60)
            self.assertEqual(answers[10].headers['Retry-After'], str(blocked['retry_after']))

    def test_password_is_hashed_once_with_and_without_an_account(self):
        # Hashing is the slow part, so its count decides how long the answer takes.
        self.make_user('known@gmail.com')
        self.make_user('google@gmail.com', password=None, google_sub='google-sub-owner')
        for email in ('known@gmail.com', 'google@gmail.com', 'unknown@gmail.com'):
            with patch.object(MD5PasswordHasher, 'encode', autospec=True, side_effect=MD5PasswordHasher.encode) as encode:
                self.guess(email)
            self.assertEqual(encode.call_count, 1, email)

    def test_right_password_is_refused_while_limited_and_works_after_the_window(self):
        self.make_user('student@gmail.com')
        self.guess('student@gmail.com', 10)
        self.assertEqual(self.log_in('student@gmail.com', self.PASSWORD).status_code, 429)

        # Trying again and again does not make the wait longer.
        started_at = set(AuthRateLimit.objects.values_list('window_started_at', flat=True))
        self.guess('student@gmail.com', 5)
        self.assertEqual(set(AuthRateLimit.objects.values_list('window_started_at', flat=True)), started_at)

        AuthRateLimit.objects.update(window_started_at=timezone.now() - timedelta(minutes=15, seconds=1))
        self.assertEqual(self.log_in('student@gmail.com', self.PASSWORD).status_code, 200)

    @override_settings(AEM_WRONG_PASSWORDS_PER_IP=11)
    def test_right_passwords_do_not_count(self):
        self.make_user('student@gmail.com')
        self.assertEqual(self.statuses('student@gmail.com', 9), [400] * 9)
        self.assertEqual(self.statuses('student@gmail.com', 15, password=self.PASSWORD), [200] * 15)
        self.assertEqual(self.statuses('student@gmail.com', 2), [400, 429])
        # Ten wrong ones so far, so this network has one left.
        self.assertEqual(self.statuses('other@gmail.com', 2), [400, 429])

    def test_deactivated_account_is_told_only_with_the_right_password(self):
        self.make_user('closed@gmail.com', is_active=False)
        self.assertEqual(self.guess('closed@gmail.com')[0].json()['code'], 'wrong_password')
        answers = self.guess('closed@gmail.com', 12, password=self.PASSWORD)
        self.assertEqual({(answer.status_code, answer.json()['code']) for answer in answers}, {(400, 'account_inactive')})

    def test_spellings_of_one_address_share_a_counter(self):
        spellings = ['isk@gmail.com', 'ISK@Gmail.com', ' isk@gmail.com ', '\u0131sk@gmail.com', 'i\u017fk@gmail.com']
        self.assertEqual([self.statuses(email, 2) for email in spellings], [[400, 400]] * 5)
        self.assertEqual([self.statuses(email) for email in spellings], [[429]] * 5)

    @override_settings(AEM_WRONG_PASSWORDS_PER_IP=12, IS_HOSTED=True)
    def test_guesses_are_limited_per_network(self):
        self.make_user('student@gmail.com')
        campus = {'HTTP_X_FORWARDED_FOR': '203.0.113.7'}
        # Only ten of these reach the password check and use up the shared limit.
        self.assertEqual(self.statuses('victim@gmail.com', 30, **campus), [400] * 10 + [429] * 20)
        self.assertEqual(self.statuses('a@gmail.com', **campus) + self.statuses('b@gmail.com', **campus), [400, 400])

        self.assertEqual(self.statuses('c@gmail.com', **campus), [429])
        self.assertEqual(self.statuses('student@gmail.com', password=self.PASSWORD, **campus), [429])
        home = {'HTTP_X_FORWARDED_FOR': '203.0.113.8'}
        self.assertEqual(self.statuses('student@gmail.com', password=self.PASSWORD, **home), [200])
        # The address stays limited from any other network.
        self.assertEqual(self.statuses('victim@gmail.com', **home), [429])

    @override_settings(AEM_WRONG_PASSWORDS_PER_IP=10)
    def test_google_and_password_reset_work_while_limited(self):
        self.make_user('student@gmail.com', verified=True)
        self.guess('student@gmail.com', 10)
        self.assertEqual(self.log_in('student@gmail.com', self.PASSWORD).status_code, 429)

        self.assertEqual(self.google_sign_in('student@gmail.com').status_code, 200)
        request = self.post('password-reset', {'email': 'student@gmail.com'})
        self.assertEqual(request.status_code, 202)
        reset = self.confirm(request, self.mailed_code(), password='BrandNewPass456')
        self.assertEqual(reset.status_code, 200)
        self.assertEqual(self.token_status(reset.json()['auth_token']), 200)

    def test_new_password_works_on_another_device_at_once(self):
        self.make_user('student@gmail.com')
        self.guess('student@gmail.com', 11)
        request = self.post('password-reset', {'email': 'student@gmail.com'})
        self.confirm(request, self.mailed_code(), password='BrandNewPass456')

        self.assertEqual(self.log_in('student@gmail.com', 'BrandNewPass456', client=Client()).status_code, 200)


class AdminPanelTests(UnmanagedModelTablesMixin, TestCase):
    required_models = (
        AEMUser,
        UserSettings,
        Event,
        Participation,
        EventLike,
        Notification,
        BroadcastMessage,
        MessageDelivery,
        AdminAuditLog,
    )

    def setUp(self):
        cache.clear()
        self.now = timezone.now()
        self.admin = self.make_user('admin@example.com', AEMUser.Roles.ADMIN, is_super_admin=True)
        self.organizer = self.make_user('lead@example.com', AEMUser.Roles.STUDENT)
        self.event = self.make_event()

    def make_user(self, email, role, **fields):
        return AEMUser.objects.create(
            full_name=email.split('@')[0],
            email=email,
            password_hash='not-used',
            role=role,
            is_active=True,
            last_seen_at=self.now,
            created_at=self.now,
            updated_at=self.now,
            **fields,
        )

    def make_event(self, status=Event.ModerationStatuses.PENDING):
        return Event.objects.create(
            creator=self.organizer,
            title='Chess tournament',
            description='Open to all levels.',
            category='sports',
            location='A208',
            image_url='',
            event_date=timezone.localdate() + timedelta(days=3),
            start_time=time(14, 0),
            end_time=time(16, 0),
            moderation_status=status,
            created_at=self.now,
            updated_at=self.now,
        )

    def call(self, method, path, data=None, user=None):
        return self.client.generic(
            method,
            path,
            data=json.dumps(data or {}),
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {issue_auth_token(user or self.admin)}',
        )

    def actions(self):
        return list(AdminAuditLog.objects.order_by('id').values_list('action', flat=True))

    def test_admin_edits_another_persons_event_without_a_new_review(self):
        Event.objects.filter(id=self.event.id).update(moderation_status=Event.ModerationStatuses.APPROVED)
        response = self.call('PATCH', f'/api/events/{self.event.id}/', {'location': 'A blok, 208-xona'})
        self.assertEqual(response.status_code, 200)
        self.event.refresh_from_db()
        self.assertEqual(self.event.location, 'A blok, 208-xona')
        self.assertEqual(self.event.moderation_status, Event.ModerationStatuses.APPROVED)
        self.assertEqual(self.event.creator_id, self.organizer.id)
        self.assertEqual(self.actions(), ['event_edited'])

    def test_other_students_still_cannot_edit(self):
        stranger = self.make_user('stranger@example.com', AEMUser.Roles.STUDENT)
        response = self.call('PATCH', f'/api/events/{self.event.id}/', {'location': 'Elsewhere'}, user=stranger)
        self.assertEqual(response.status_code, 403)

    def test_history_records_reviews_users_and_deletions(self):
        second = self.make_event()
        self.call('PATCH', f'/api/admin/events/{self.event.id}/moderate/', {'moderation_status': 'approved'})
        self.call(
            'PATCH',
            f'/api/admin/events/{second.id}/moderate/',
            {'moderation_status': 'rejected', 'rejection_reason': 'No place given'},
        )
        self.call('PATCH', f'/api/admin/users/{self.organizer.id}/', {'is_active': False})
        self.call('DELETE', '/api/admin/events/', {'event_ids': [second.id]})

        rows = self.call('GET', '/api/admin/activity/').json()['results']
        self.assertEqual(
            [row['action'] for row in rows],
            ['event_deleted', 'user_status_changed', 'event_rejected', 'event_approved'],
        )
        self.assertEqual(rows[0]['target_id'], second.id)
        self.assertEqual(rows[2]['reason'], 'No place given')
        self.assertEqual(rows[3]['admin_name'], 'admin')

    def test_plain_admin_reviews_events_and_nothing_else(self):
        reviewer = self.make_user('reviewer@example.com', AEMUser.Roles.ADMIN)
        approved = self.call(
            'PATCH', f'/api/admin/events/{self.event.id}/moderate/', {'moderation_status': 'approved'}, user=reviewer,
        )
        self.assertEqual(approved.status_code, 200)
        dashboard = self.call('GET', '/api/admin/dashboard/', user=reviewer)
        self.assertEqual((dashboard.status_code, dashboard.json()['recent_users']), (200, []))
        self.assertTrue(self.call('GET', '/api/admin/dashboard/').json()['recent_users'])

        for method, path in (
            ('GET', '/api/admin/users/'),
            ('PATCH', f'/api/admin/users/{self.organizer.id}/'),
            ('GET', '/api/admin/broadcasts/'),
            ('POST', '/api/admin/broadcasts/'),
            ('DELETE', '/api/admin/broadcasts/1/'),
            ('GET', '/api/admin/activity/'),
            ('POST', '/api/admin/reminders/send/'),
        ):
            with self.subTest(path=path, method=method):
                self.assertEqual(self.call(method, path, {'is_active': False}, user=reviewer).status_code, 403)
        me = self.call('GET', '/api/auth/me/', user=reviewer).json()['user']
        self.assertEqual((me['role'], me['is_super_admin']), ('admin', False))

    @override_settings(AEM_OWNER_EMAILS=('owner@example.com',))
    def test_super_admin_appoints_admins_and_only_the_owner_appoints_super_admins(self):
        owner = self.make_user('owner@example.com', AEMUser.Roles.ADMIN)
        other = self.make_user('other@example.com', AEMUser.Roles.ADMIN, is_super_admin=True)
        path = f'/api/admin/users/{self.organizer.id}/'

        def access():
            self.organizer.refresh_from_db()
            return self.organizer.role, self.organizer.is_super_admin

        self.assertEqual(self.call('PATCH', path, {'role': 'admin'}).status_code, 200)
        self.assertEqual(access(), ('admin', False))
        self.assertEqual(self.call('PATCH', path, {'role': 'super_admin'}).status_code, 400)
        self.assertEqual(access(), ('admin', False))

        promoted = self.call('PATCH', path, {'role': 'super_admin'}, user=owner)
        self.assertEqual((promoted.status_code, promoted.json()['user']['is_super_admin']), (200, True))
        self.assertEqual(access(), ('admin', True))

        for change in ({'role': 'student'}, {'role': 'admin'}, {'is_active': False}):
            for target in (other, owner, self.admin):
                with self.subTest(change=change, target=target.email):
                    self.assertEqual(self.call('PATCH', f'/api/admin/users/{target.id}/', change).status_code, 400)

        self.assertEqual(self.call('PATCH', path, {'role': 'admin'}, user=owner).status_code, 200)
        self.assertEqual(self.call('PATCH', path, {'role': 'student'}).status_code, 200)
        self.assertEqual(access(), ('student', False))
        self.assertEqual(
            [(row.target_details['previous_role'], row.target_details['role']) for row in AdminAuditLog.objects.order_by('id')],
            [('student', 'admin'), ('admin', 'super_admin'), ('super_admin', 'admin'), ('admin', 'student')],
        )

    def test_study_group_is_kept_in_the_account(self):
        def save(**data):
            return self.call('PATCH', '/api/auth/me/', data, user=self.organizer)

        before = self.call('GET', '/api/auth/me/', user=self.organizer).json()['user']
        self.assertEqual((before['study_group'], before['study_parts']), (None, []))

        saved = save(study_group='I26D', study_parts=['Int']).json()['user']
        self.assertEqual((saved['study_group'], saved['study_parts']), ('I26D', ['Int']))
        self.assertEqual(save(full_name='New name').json()['user']['study_group'], 'I26D')
        users = self.call('GET', '/api/admin/users/').json()['results']
        self.assertIn('I26D', [user['study_group'] for user in users])

        self.assertEqual(save(study_group='', study_parts=[]).json()['user']['study_group'], '')
        self.assertEqual(save(study_group='x' * 41).status_code, 400)
        self.assertEqual(save(role='admin', is_super_admin=True).json()['user']['role'], 'student')
        self.organizer.refresh_from_db()
        self.assertFalse(self.organizer.is_super_admin)

    def test_history_is_for_admins_only(self):
        self.assertEqual(self.call('GET', '/api/admin/activity/', user=self.organizer).status_code, 403)

    def test_failed_history_write_does_not_undo_the_action(self):
        with patch('accounts.views.AdminAuditLog.objects.create', side_effect=ProgrammingError('no table')):
            response = self.call(
                'PATCH', f'/api/admin/events/{self.event.id}/moderate/', {'moderation_status': 'approved'},
            )
        self.assertEqual(response.status_code, 200)
        self.event.refresh_from_db()
        self.assertEqual(self.event.moderation_status, Event.ModerationStatuses.APPROVED)

    def test_scheduled_announcement_can_be_cancelled_but_a_sent_one_cannot(self):
        message = {'subject': 'Hello', 'body': 'Text', 'recipient_filter': 'admins'}
        later = (timezone.now() + timedelta(days=1)).isoformat()
        scheduled = self.call('POST', '/api/admin/broadcasts/', {**message, 'scheduled_at': later}).json()
        self.assertEqual(self.call('DELETE', f"/api/admin/broadcasts/{scheduled['id']}/").status_code, 200)
        self.assertFalse(BroadcastMessage.objects.filter(id=scheduled['id']).exists())

        cache.clear()
        sent = self.call('POST', '/api/admin/broadcasts/', message).json()
        self.assertEqual(sent['status'], 'sent')
        self.assertEqual(self.call('DELETE', f"/api/admin/broadcasts/{sent['id']}/").status_code, 400)
        self.assertTrue(BroadcastMessage.objects.filter(id=sent['id']).exists())
        self.assertEqual(self.actions(), ['broadcast_scheduled', 'broadcast_cancelled', 'broadcast_sent'])

    def test_announcements_list_tells_how_many_people_each_choice_reaches(self):
        audience = self.call('GET', '/api/admin/broadcasts/').json()['audience']
        self.assertEqual(audience, {'all': 2, 'students': 1, 'organizers': 0, 'admins': 1})
