import json
from datetime import time, timedelta
from io import StringIO
from unittest.mock import patch

from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from django.utils import timezone

from . import cabinet_files
from .auth_tokens import issue_auth_token
from .core_schema import ensure_core_schema
from .models import AdminAuditLog, AEMUser, Event, GroupPost, GroupPostFile, Notification, Participation, UserSettings
from .timetable import TimetableUnavailable

TODAY = timezone.localdate()
# A Monday within reach, so that lessons fall on known days.
MONDAY = TODAY + timedelta(days=7 - TODAY.weekday())
TUESDAY = MONDAY + timedelta(days=1)


def lesson(day, first, subject, teacher, room, groups, last=None):
    return {
        'day': day,
        'first': first,
        'last': last or first,
        'subject': subject,
        'teachers': [teacher],
        'rooms': [room],
        'groups': [{'name': name, 'part': part} for name, part in groups],
    }


TIMETABLE = {
    'id': '1',
    'title': 'Spring',
    'from': (TODAY - timedelta(days=30)).isoformat(),
    'to': (TODAY + timedelta(days=80)).isoformat(),
    'is_exam': False,
    'periods': [{'n': n, 'start': f'{8 + n:02}:00', 'end': f'{8 + n:02}:50'} for n in range(1, 9)],
    'groups': [{'name': 'I40D', 'parts': [['Int', 'Adv']]}, {'name': 'K26A', 'parts': []}, {'name': 'M10B', 'parts': []}],
    'teachers': ['Karimov A.', 'Lee S.'],
    'rooms': [{'name': name, 'block': 'A', 'seats': 30} for name in ('A-201', 'A-202', 'A-203')],
    'lessons': [
        lesson(0, 1, 'Algorithms', 'Karimov A.', 'A-201', [('I40D', ''), ('K26A', '')], last=2),
        lesson(0, 4, 'English', 'Karimov A.', 'A-201', [('I40D', 'Int')]),
        lesson(0, 1, 'Physics', 'Lee S.', 'A-202', [('M10B', '')], last=2),
        lesson(1, 3, 'Physics', 'Lee S.', 'A-203', [('I40D', '')]),
    ],
}


class CabinetTestCase(TestCase):
    """Runs on the tables the real schema statements make."""

    @classmethod
    def setUpClass(cls):
        # Before the test's own transaction: the schema file ends with COMMIT.
        call_command('bootstrap_schema', stdout=StringIO())
        super().setUpClass()

    @classmethod
    def setUpTestData(cls):
        cls.now = timezone.now()
        cls.admin = cls.make_user('rector@example.com', role=AEMUser.Roles.ADMIN, is_super_admin=True)
        cls.teacher = cls.make_user('karimov@example.com', teacher_name='Karimov A.', teacher_confirmed_at=cls.now)
        cls.curator = cls.make_user('curator@example.com')
        cls.curator.curated_groups.create(group_name='I40D')
        cls.student = cls.make_user('student@example.com', study_group='I40D', language='uz')
        cls.advanced = cls.make_user('advanced@example.com', study_group='I40D', study_parts=['Adv'], language='ru')
        cls.other_group = cls.make_user('other@example.com', study_group='M10B')

    @classmethod
    def make_user(cls, email, *, language='en', **fields):
        user = AEMUser.objects.create(
            full_name=email.split('@')[0].capitalize(),
            email=email,
            password_hash='not-used',
            role=fields.pop('role', AEMUser.Roles.STUDENT),
            is_active=True,
            last_seen_at=cls.now,
            created_at=cls.now,
            updated_at=cls.now,
            **fields,
        )
        UserSettings.objects.create(user=user, language_code=language, created_at=cls.now, updated_at=cls.now)
        return user

    def setUp(self):
        cache.clear()
        patcher = patch('accounts.cabinet.get_timetables', return_value=[TIMETABLE])
        self.timetables = patcher.start()
        self.addCleanup(patcher.stop)

    def call(self, method, path, user, data=None, expect=200):
        response = self.client.generic(
            method,
            f'/api/{path}',
            data=json.dumps(data or {}),
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {issue_auth_token(user)}',
        )
        self.assertEqual(response.status_code, expect, response.content[:400])
        return response.json() if response.content else None

    def refuse(self, code, method, path, user, data=None, expect=400):
        self.assertEqual(self.call(method, path, user, data, expect)['code'], code)

    def notices(self, user):
        return list(Notification.objects.filter(user=user).order_by('id').values_list('title', flat=True))

    def task(self, **changes):
        return {
            'kind': 'task',
            'subject': 'Algorithms',
            'title': 'Sorting',
            'body': 'Pages 10-12',
            'due_on': MONDAY.isoformat(),
            'audience': [{'name': 'I40D', 'part': ''}, {'name': 'K26A', 'part': ''}],
            **changes,
        }

    def change(self, kind, **changes):
        return {
            'kind': 'change',
            'subject': 'Algorithms',
            'lesson_date': MONDAY.isoformat(),
            'change': {'type': kind, 'first': 1, **changes},
        }

    def feed(self, user):
        return self.call('GET', 'cabinet/feed/', user)['posts']


class ProfessorTests(CabinetTestCase):
    def test_homework_reaches_the_group_and_nobody_else(self):
        post = self.call('POST', 'cabinet/posts/', self.teacher, self.task(), 201)['post']
        self.assertEqual(post['author'], 'Karimov A.')
        self.assertEqual([item['title'] for item in self.feed(self.student)], ['Sorting'])
        self.assertEqual(self.feed(self.other_group), [])
        self.assertEqual(self.notices(self.student), ['Yangi vazifa: Sorting'])
        self.assertEqual(self.notices(self.advanced), ['Новое задание: Sorting'])
        self.assertEqual(self.notices(self.other_group), [])
        self.assertEqual(Notification.objects.filter(user=self.student).get().link_url, '/timetable?tab=tasks')

    def test_half_of_a_group_gets_only_its_own_homework(self):
        data = self.task(subject='English', audience=[{'name': 'I40D', 'part': 'Int'}])
        self.call('POST', 'cabinet/posts/', self.teacher, data, 201)
        # Nobody knows this student's half, so it is better to show the homework.
        self.assertEqual(len(self.feed(self.student)), 1)
        self.assertEqual(self.feed(self.advanced), [])

    def test_homework_for_another_own_group(self):
        # K26A has Algorithms with this professor, not English.
        data = self.task(subject='English', audience=[{'name': 'K26A', 'part': ''}])
        post = self.call('POST', 'cabinet/posts/', self.teacher, data, 201)['post']
        self.assertEqual(post['audience'], [{'name': 'K26A', 'part': ''}])

    def test_only_own_groups_and_subjects(self):
        path = 'cabinet/posts/'
        self.refuse('not_your_group', 'POST', path, self.teacher, self.task(audience=[{'name': 'M10B', 'part': ''}]), 403)
        self.refuse('not_your_group', 'POST', path, self.teacher, self.task(subject='Physics'), 403)
        self.refuse('groups_required', 'POST', path, self.teacher, self.task(audience=[]))
        self.refuse('teacher_only', 'POST', path, self.student, self.task(), 403)
        self.refuse('teacher_only', 'POST', path, self.curator, self.task(), 403)
        self.assertFalse(GroupPost.objects.exists())

    def test_waiting_professor_has_no_rights_yet(self):
        waiting = self.make_user('lee@example.com', teacher_name='Lee S.')
        data = self.task(subject='Physics', audience=[{'name': 'M10B', 'part': ''}])
        self.refuse('teacher_only', 'POST', 'cabinet/posts/', waiting, data, 403)
        self.refuse('no_cabinet', 'GET', 'cabinet/', waiting, expect=403)

    def test_homework_needs_a_title_and_a_coming_due_date(self):
        path = 'cabinet/posts/'
        self.refuse('title_required', 'POST', path, self.teacher, self.task(title=' '))
        self.refuse('due_required', 'POST', path, self.teacher, self.task(due_on=''))
        yesterday = (TODAY - timedelta(days=1)).isoformat()
        self.refuse('due_passed', 'POST', path, self.teacher, self.task(due_on=yesterday))

    def test_editing_tells_students_only_about_a_new_due_date(self):
        post = self.call('POST', 'cabinet/posts/', self.teacher, self.task(), 201)['post']
        path = f'cabinet/posts/{post["id"]}/'
        self.call('PUT', path, self.teacher, self.task(title='Sorting again'))
        self.assertEqual(len(self.notices(self.student)), 1)
        self.call('PUT', path, self.teacher, self.task(due_on=TUESDAY.isoformat()))
        self.assertEqual(self.notices(self.student)[1], 'Vazifa muddati o‘zgardi: Sorting')
        self.call('PUT', path, self.teacher, self.task(audience=[{'name': 'K26A', 'part': ''}]))
        self.assertEqual(self.feed(self.student), [])

    def test_old_homework_can_still_be_corrected(self):
        post = self.call('POST', 'cabinet/posts/', self.teacher, self.task(), 201)['post']
        past = TODAY - timedelta(days=3)
        GroupPost.objects.filter(id=post['id']).update(due_on=past)
        self.call('PUT', f'cabinet/posts/{post["id"]}/', self.teacher, self.task(title='New', due_on=past.isoformat()))

    def test_nobody_touches_another_persons_post(self):
        post = self.call('POST', 'cabinet/posts/', self.teacher, self.task(), 201)['post']
        for user in (self.student, self.curator, self.admin):
            self.call('PUT', f'cabinet/posts/{post["id"]}/', user, self.task(), 404)
            self.call('DELETE', f'cabinet/posts/{post["id"]}/', user, expect=404)
        self.call('DELETE', f'cabinet/posts/{post["id"]}/', self.teacher, expect=204)
        self.assertEqual(self.feed(self.student), [])

    def test_home_lists_own_posts_and_group_sizes(self):
        self.call('POST', 'cabinet/posts/', self.teacher, self.task(), 201)
        home = self.call('GET', 'cabinet/', self.teacher)
        self.assertEqual(len(home['posts']), 1)
        self.assertEqual(home['member_counts'], {'I40D': 2, 'K26A': 0})

    def test_timetable_down(self):
        self.timetables.side_effect = TimetableUnavailable
        self.refuse('timetable_unavailable', 'POST', 'cabinet/posts/', self.teacher, self.task(), 503)


class LessonChangeTests(CabinetTestCase):
    def send(self, data, expect=201):
        return self.call('POST', 'cabinet/posts/', self.teacher, data, expect)

    def refuse_change(self, code, data):
        self.refuse(code, 'POST', 'cabinet/posts/', self.teacher, data)

    def test_cancelled_lesson(self):
        post = self.send(self.change('cancelled'))['post']
        self.assertIsNone(post['change']['to'])
        self.assertEqual(post['change']['lesson']['start'], '09:00')
        self.assertEqual({item['name'] for item in post['audience']}, {'I40D', 'K26A'})
        self.assertEqual(self.notices(self.student), ['Dars bekor bo‘ldi: Algorithms'])

    def test_taking_a_change_back_tells_the_students(self):
        post = self.send(self.change('cancelled'))['post']
        self.call('DELETE', f'cabinet/posts/{post["id"]}/', self.teacher, expect=204)
        self.assertEqual(self.notices(self.student)[1], 'Dars jadval bo‘yicha o‘tadi: Algorithms')

    def test_new_room(self):
        to = self.send(self.change('room', room='A-203'))['post']['change']['to']
        self.assertEqual((to['room'], to['first'], to['last'], to['date']), ('A-203', 1, 2, MONDAY.isoformat()))
        self.refuse_change('room_required', self.change('room', room='Z-999'))
        self.refuse_change('same_room', self.change('room', room='A-201'))
        self.refuse_change('room_taken', self.change('room', room='A-202'))

    def test_moved_lesson_keeps_its_length(self):
        data = self.change('moved', date=TUESDAY.isoformat(), to_first=5, room='A-201')
        to = self.send(data)['post']['change']['to']
        self.assertEqual((to['date'], to['first'], to['last'], to['start']), (TUESDAY.isoformat(), 5, 6, '13:00'))
        notice = Notification.objects.get(user=self.student)
        self.assertIn('A-201', notice.message)
        self.assertIn('13:00–14:50', notice.message)

    def test_moved_lesson_must_fit(self):
        def moved(**values):
            return self.change('moved', **{'date': TUESDAY.isoformat(), 'to_first': 5, 'room': 'A-201', **values})

        self.refuse_change('time_required', moved(to_first=8))
        self.refuse_change('same_time', moved(date=MONDAY.isoformat(), to_first=1))
        self.refuse_change('date_passed', moved(date=(TODAY - timedelta(days=1)).isoformat()))
        self.refuse_change('room_taken', moved(to_first=2, room='A-203'))

    def test_one_lesson_has_one_change(self):
        self.send(self.change('cancelled'))
        self.send(self.change('room', room='A-203'))
        self.assertEqual([post['change']['type'] for post in self.feed(self.student)], ['room'])

    def test_two_professors_cannot_take_one_room(self):
        self.send(self.change('moved', date=TUESDAY.isoformat(), to_first=5, room='A-201'))
        lee = self.make_user('lee@example.com', teacher_name='Lee S.', teacher_confirmed_at=self.now)
        data = {
            'kind': 'change',
            'subject': 'Physics',
            'lesson_date': MONDAY.isoformat(),
            'change': {'type': 'moved', 'first': 1, 'date': TUESDAY.isoformat(), 'to_first': 6, 'room': 'A-201'},
        }
        self.refuse('room_taken', 'POST', 'cabinet/posts/', lee, data)
        self.assertEqual([item['room'] for item in self.call('GET', 'cabinet/', lee)['room_changes']], ['A-201'])

    def test_the_other_half_of_the_group_keeps_its_room(self):
        parallel = lesson(0, 4, 'English', 'Lee S.', 'A-202', [('I40D', 'Adv')])
        self.timetables.return_value = [{**TIMETABLE, 'lessons': [*TIMETABLE['lessons'], parallel]}]
        data = {**self.change('room', room='A-202', first=4), 'subject': 'English'}
        self.refuse_change('room_taken', data)

    def test_a_shared_lesson_has_one_change(self):
        shared = lesson(0, 1, 'Algorithms', 'Karimov A.', 'A-201', [('I40D', '')])
        shared['teachers'].append('Lee S.')
        self.timetables.return_value = [{**TIMETABLE, 'lessons': [shared]}]
        lee = self.make_user('lee@example.com', teacher_name='Lee S.', teacher_confirmed_at=self.now)
        self.send(self.change('cancelled'))
        self.call('POST', 'cabinet/posts/', lee, self.change('room', room='A-203'), 201)
        self.assertEqual([post['change']['type'] for post in self.feed(self.student)], ['room'])

    @override_settings(AEM_EMAIL_ENABLED=True)
    def test_large_groups_are_emailed_in_batches(self):
        with patch('accounts.cabinet.EMAIL_BATCH', 1), patch('accounts.cabinet._is_soon', return_value=True):
            for name in ('a', 'b'):
                self.make_user(f'{name}@example.com', study_group='I40D')
            self.send(self.change('cancelled'))
        self.assertTrue(all(len(message.bcc) == 1 for message in mail.outbox))
        self.assertEqual(len(mail.outbox), 4)

    def test_only_own_lessons_on_their_own_days(self):
        self.refuse_change('lesson_not_found', {**self.change('cancelled'), 'lesson_date': TUESDAY.isoformat()})
        self.refuse_change('lesson_not_found', {**self.change('cancelled'), 'subject': 'Physics'})
        last_monday = (MONDAY - timedelta(days=14)).isoformat()
        self.refuse_change('lesson_passed', {**self.change('cancelled'), 'lesson_date': last_monday})

    @override_settings(AEM_EMAIL_ENABLED=True)
    def test_only_urgent_changes_are_emailed(self):
        self.send(self.change('cancelled'))
        soon = MONDAY <= TODAY + timedelta(days=1)
        self.assertEqual(len(mail.outbox), 2 if soon else 0)
        mail.outbox.clear()
        with patch('accounts.cabinet.timezone.localdate', return_value=MONDAY):
            self.send(self.change('room', room='A-203'))
        self.assertEqual({tuple(message.bcc) for message in mail.outbox}, {(self.student.email,), (self.advanced.email,)})
        self.assertTrue(all(message.to == [] for message in mail.outbox))


@override_settings(AEM_SUPABASE_URL='https://files.example.com', AEM_SUPABASE_SERVICE_KEY='key')
class FileTests(CabinetTestCase):
    def setUp(self):
        super().setUp()
        patcher = patch(
            'accounts.cabinet_files._storage_request',
            side_effect=lambda path, payload, method='POST': {'url': f'/{path}?token=t'},
        )
        self.storage = patcher.start()
        self.addCleanup(patcher.stop)

    def upload(self, name='week 1.pptx'):
        path = self.call('POST', 'cabinet/files/', self.teacher, {'name': name, 'size': 1000})['path']
        return {'name': name, 'size': 1000, 'path': path}

    def material(self, *files, **changes):
        return self.task(**{'kind': 'material', 'title': 'Week 1', 'body': '', 'files': list(files), **changes})

    def test_upload_address(self):
        answer = self.call('POST', 'cabinet/files/', self.teacher, {'name': 'a.PDF', 'size': 5})
        self.assertRegex(answer['path'], rf'^posts/{self.teacher.id}/[0-9a-f]+\.pdf$')
        self.assertTrue(answer['upload_url'].startswith('https://files.example.com/storage/v1/object/upload/sign/group-files/'))
        for name in ('Marks.XLSX', 'marks.xlsm', 'marks.xlsb', 'marks.ods', 'marks.csv', 'data.7z', 'listening.mp3'):
            path = self.call('POST', 'cabinet/files/', self.teacher, {'name': name, 'size': 5})['path']
            self.assertTrue(cabinet_files.is_own_path(self.teacher, path), name)
        for name in ('virus.exe', 'page.html', 'picture.svg', 'marks'):
            self.refuse('file_type', 'POST', 'cabinet/files/', self.teacher, {'name': name, 'size': 5})
        self.refuse('file_empty', 'POST', 'cabinet/files/', self.teacher, {'name': 'a.csv', 'size': 0})
        self.refuse('file_size', 'POST', 'cabinet/files/', self.teacher, {'name': 'a.pdf', 'size': 26 * 1024 * 1024})
        self.refuse('no_cabinet', 'POST', 'cabinet/files/', self.student, {'name': 'a.pdf', 'size': 5}, 403)

    def test_students_of_the_group_open_files_and_others_do_not(self):
        post = self.call('POST', 'cabinet/posts/', self.teacher, self.material(self.upload()), 201)['post']
        self.assertNotIn('path', post['files'][0])
        path = f'cabinet/files/{post["files"][0]["id"]}/'
        self.assertIn('download=week%201.pptx', self.call('GET', path, self.student)['url'])
        self.call('GET', path, self.teacher)
        self.call('GET', path, self.other_group, expect=404)
        self.call('GET', path, self.curator, expect=404)

    def test_material_needs_a_file_or_a_text(self):
        self.refuse('files_required', 'POST', 'cabinet/posts/', self.teacher, self.material())
        self.call('POST', 'cabinet/posts/', self.teacher, self.material(body='https://example.com/video'), 201)

    def test_files_can_be_replaced(self):
        first, second = self.upload(), self.upload('week 2.pdf')
        post = self.call('POST', 'cabinet/posts/', self.teacher, self.material(first, second), 201)['post']
        keep, drop = post['files']
        data = self.material({'id': keep['id']}, self.upload('new.zip'))
        files = self.call('PUT', f'cabinet/posts/{post["id"]}/', self.teacher, data)['post']['files']
        self.assertEqual([file['name'] for file in files], ['week 1.pptx', 'new.zip'])
        self.assertFalse(GroupPostFile.objects.filter(id=drop['id']).exists())
        deleted = [call for call in self.storage.call_args_list if call.kwargs.get('method') == 'DELETE']
        self.assertEqual(deleted[0].args[1], {'prefixes': [second['path']]})

    def test_a_file_of_another_person_cannot_be_attached(self):
        theirs = f'posts/{self.admin.id}/{"a" * 24}.pdf'
        for path in (theirs, f'posts/{self.teacher.id}/../../{theirs}', f'posts/{self.teacher.id}/{"a" * 24}.pdf/x'):
            stolen = {**self.upload(), 'path': path}
            self.refuse('invalid', 'POST', 'cabinet/posts/', self.teacher, self.material(stolen))
        file = self.upload()
        self.call('POST', 'cabinet/posts/', self.teacher, self.material(file), 201)
        self.refuse('invalid', 'POST', 'cabinet/posts/', self.teacher, self.material(file))


class CuratorTests(CabinetTestCase):
    def make_event(self, **fields):
        return Event.objects.create(
            **{
                'creator': self.admin,
                'title': 'Chess',
                'description': 'Open to all.',
                'category': 'sports',
                'location': 'A-201',
                'image_url': '/event-images/default-event.svg',
                'event_date': TODAY + timedelta(days=3),
                'start_time': time(14),
                'end_time': time(16),
                'moderation_status': Event.ModerationStatuses.APPROVED,
                'created_at': self.now,
                'updated_at': self.now,
                **fields,
            },
        )

    def message(self, **changes):
        return {'kind': 'message', 'title': 'Meeting', 'body': 'Room A-201', 'audience': [{'name': 'I40D'}], **changes}

    def test_message_to_own_group_only(self):
        post = self.call('POST', 'cabinet/posts/', self.curator, self.message(), 201)['post']
        self.assertEqual(post['author'], 'Curator')
        self.assertEqual(self.notices(self.student), ['Tutordan: Meeting'])
        data = self.message(audience=[{'name': 'M10B'}])
        self.refuse('not_your_group', 'POST', 'cabinet/posts/', self.curator, data, 403)
        self.refuse('not_your_group', 'POST', 'cabinet/posts/', self.teacher, self.message(), 403)

    def test_invitation(self):
        event = self.make_event()
        post = self.call('POST', 'cabinet/posts/', self.curator, self.message(event_id=event.id), 201)['post']
        self.assertEqual((post['title'], post['event']['id']), ('Chess', event.id))
        self.assertEqual(Notification.objects.get(user=self.student).link_url, f'/events/{event.id}?post={GroupPost.objects.get().id}')
        waiting = self.make_event(moderation_status=Event.ModerationStatuses.PENDING)
        self.refuse('event_not_found', 'POST', 'cabinet/posts/', self.curator, self.message(event_id=waiting.id))

    def test_members_and_their_events(self):
        event = self.make_event()
        Participation.objects.create(
            user=self.student,
            event=event,
            status=Participation.Statuses.JOINED,
            joined_at=self.now,
            checked_in_at=self.now,
        )
        members = self.call('GET', 'cabinet/groups/I40D/', self.curator)['members']
        self.assertEqual([item['full_name'] for item in members], ['Advanced', 'Student'])
        self.assertEqual([(item['title'], item['came']) for item in members[1]['events']], [('Chess', True)])
        self.refuse('curator_only', 'GET', 'cabinet/groups/M10B/', self.curator, expect=403)
        self.refuse('curator_only', 'GET', 'cabinet/groups/I40D/', self.teacher, expect=403)

    def test_confirm_and_remove(self):
        ids = [self.student.id, self.other_group.id]
        members = self.call('PATCH', 'cabinet/groups/I40D/', self.curator, {'confirm': ids})['members']
        self.assertEqual([item['is_confirmed'] for item in members], [False, True])
        self.other_group.refresh_from_db()
        self.assertIsNone(self.other_group.group_confirmed_at)

        self.call('DELETE', f'cabinet/groups/I40D/members/{self.student.id}/', self.curator, expect=204)
        self.student.refresh_from_db()
        self.assertIsNone(self.student.study_group)
        self.assertEqual(self.notices(self.student), ['Guruhingizni qayta tanlang'])
        path = f'cabinet/groups/I40D/members/{self.other_group.id}/'
        self.refuse('member_not_found', 'DELETE', path, self.curator, expect=404)

    def test_a_new_group_needs_a_new_confirmation(self):
        self.call('PATCH', 'cabinet/groups/I40D/', self.curator, {'confirm': [self.student.id]})
        self.call('PATCH', 'auth/me/', self.student, {'study_group': 'I40D', 'study_parts': ['Int']})
        self.student.refresh_from_db()
        self.assertIsNotNone(self.student.group_confirmed_at)
        self.call('PATCH', 'auth/me/', self.student, {'study_group': 'K26A'})
        self.student.refresh_from_db()
        self.assertIsNone(self.student.group_confirmed_at)


class AppointmentTests(CabinetTestCase):
    def appoint(self, user, data, by=None, expect=200):
        return self.call('PUT', f'admin/users/{user.id}/cabinet/', by or self.admin, data, expect)

    def test_professor_asks_and_super_admin_confirms(self):
        lee = self.make_user('lee@example.com')
        self.refuse('teacher_not_found', 'PUT', 'cabinet/teacher/', lee, {'name': 'Nobody'})
        self.refuse('teacher_taken', 'PUT', 'cabinet/teacher/', lee, {'name': 'Karimov A.'})
        user = self.call('PUT', 'cabinet/teacher/', lee, {'name': 'Lee S.'})['user']
        self.assertEqual((user['teacher_name'], user['is_teacher']), ('Lee S.', False))
        self.assertEqual(self.call('GET', 'admin/dashboard/', self.admin)['cabinet_requests'], 1)

        user = self.appoint(lee, {'teacher_name': 'Lee S.'})['user']
        self.assertTrue(user['is_teacher'])
        self.assertEqual(self.notices(lee), ['Your professor cabinet is open'])
        self.assertEqual(self.call('GET', 'admin/dashboard/', self.admin)['cabinet_requests'], 0)
        self.refuse('already_teacher', 'PUT', 'cabinet/teacher/', lee, {'name': ''})

        self.appoint(lee, {'teacher_name': ''})
        self.refuse('no_cabinet', 'GET', 'cabinet/', lee, expect=403)
        self.assertEqual(
            list(AdminAuditLog.objects.order_by('id').values_list('action', flat=True)),
            ['teacher_confirmed', 'teacher_removed'],
        )

    def test_future_hour_makes_a_tutor_not_a_professor(self):
        hour = lesson(2, 1, 'Future  hour', 'Tutor T.', 'A-201', [('I40D', '')])
        names = [*TIMETABLE['teachers'], 'Tutor T.']
        # Watching an exam does not make a professor either.
        exam = {**TIMETABLE, 'id': '2', 'is_exam': True, 'teachers': names, 'lessons': [lesson(0, 1, 'Physics', 'Tutor T.', 'A-201', [('I40D', '')])]}
        self.timetables.return_value = [{**TIMETABLE, 'teachers': names, 'lessons': [*TIMETABLE['lessons'], hour]}, exam]
        self.refuse('teacher_not_found', 'PUT', 'cabinet/teacher/', self.student, {'name': 'Tutor T.'})
        # Somebody who also teaches a subject is a professor as well.
        both = {**hour, 'teachers': ['Lee S.']}
        self.timetables.return_value = [{**TIMETABLE, 'lessons': [*TIMETABLE['lessons'], both]}]
        self.call('PUT', 'cabinet/teacher/', self.student, {'name': 'Lee S.'})

    def test_declined_request(self):
        lee = self.make_user('lee@example.com', teacher_name='Lee S.')
        self.appoint(lee, {'teacher_name': ''})
        self.assertEqual(self.notices(lee), ['Your professor request was declined'])

    def test_groups_move_between_curators(self):
        user = self.appoint(self.teacher, {'curator_groups': ['I40D', 'K26A']})['user']
        self.assertEqual(user['curator_groups'], ['I40D', 'K26A'])
        self.assertTrue(user['is_teacher'])
        self.refuse('curator_only', 'GET', 'cabinet/groups/I40D/', self.curator, expect=403)
        self.appoint(self.teacher, {'curator_groups': ['K26A']})
        self.assertEqual(self.call('GET', 'auth/me/', self.teacher)['user']['curator_groups'], ['K26A'])
        self.appoint(self.teacher, {'curator_groups': ['NOPE']}, expect=400)

    def ask(self, user, groups, expect=200, **data):
        return self.call('PUT', 'cabinet/tutor/', user, {'groups': groups, **data}, expect)

    def test_tutor_asks_and_super_admin_confirms(self):
        new = self.make_user('new@example.com')
        self.refuse('group_not_found', 'PUT', 'cabinet/tutor/', new, {'groups': ['NOPE']})
        self.refuse('invalid', 'PUT', 'cabinet/tutor/', new, {'groups': 'K26A'})
        self.assertEqual(self.call('GET', 'cabinet/tutor/', new)['taken'], ['I40D'])
        self.assertEqual(self.call('GET', 'cabinet/tutor/', self.curator)['taken'], [])
        user = self.ask(new, ['M10B', 'K26A', 'I40D'])['user']
        self.assertEqual((user['tutor_request'], user['curator_groups']), (['I40D', 'K26A', 'M10B'], []))
        self.assertEqual(self.call('GET', 'admin/dashboard/', self.admin)['cabinet_requests'], 1)
        # Asking opens nothing.
        self.refuse('no_cabinet', 'GET', 'cabinet/', new, expect=403)
        self.refuse('curator_only', 'GET', 'cabinet/groups/K26A/', new, expect=403)

        # The super admin leaves I40D with its tutor.
        user = self.appoint(new, {'tutor_groups': ['K26A', 'M10B']})['user']
        self.assertEqual((user['tutor_request'], user['curator_groups']), ([], ['K26A', 'M10B']))
        self.assertEqual(self.notices(new), ['Your tutor workspace is open'])
        self.assertEqual(self.call('GET', 'admin/dashboard/', self.admin)['cabinet_requests'], 0)
        self.call('GET', 'cabinet/groups/K26A/', new)
        self.call('GET', 'cabinet/groups/I40D/', self.curator)
        log = AdminAuditLog.objects.get()
        self.assertEqual((log.action, log.target_details['groups']), ('curator_assigned', 'K26A, M10B'))

    def test_tutor_changes_groups(self):
        self.ask(self.curator, ['K26A'])
        # Until the answer everything stays as it was.
        self.call('GET', 'cabinet/groups/I40D/', self.curator)
        user = self.appoint(self.curator, {'tutor_groups': ['K26A']})['user']
        self.assertEqual(user['curator_groups'], ['K26A'])
        self.assertEqual(self.notices(self.curator), ['Your groups have changed'])
        # The same groups again are not a request.
        self.assertEqual(self.ask(self.curator, ['K26A'])['user']['tutor_request'], [])

    def test_tutor_request_is_declined(self):
        self.ask(self.curator, ['I40D', 'K26A'])
        user = self.appoint(self.curator, {'tutor_groups': []})['user']
        self.assertEqual((user['tutor_request'], user['curator_groups']), ([], ['I40D']))
        self.assertEqual(self.notices(self.curator), ['Your tutor request was declined'])
        self.assertEqual(AdminAuditLog.objects.get().action, 'curator_rejected')

    def test_answer_fits_the_request(self):
        new = self.make_user('new@example.com')
        path = f'admin/users/{new.id}/cabinet/'
        self.refuse('request_changed', 'PUT', path, self.admin, {'tutor_groups': ['K26A']}, 409)
        self.ask(new, ['K26A'])
        self.refuse('request_changed', 'PUT', path, self.admin, {'tutor_groups': ['K26A', 'M10B']}, 409)
        self.assertEqual(self.ask(new, [])['user']['tutor_request'], [])
        self.refuse('request_changed', 'PUT', path, self.admin, {'tutor_groups': []}, 409)
        self.assertEqual(self.notices(new), [])
        # Groups given by hand answer the request too.
        self.ask(new, ['K26A'])
        self.assertEqual(self.appoint(new, {'curator_groups': ['M10B']})['user']['tutor_request'], [])
        self.appoint(new, {'tutor_groups': ['K26A']}, by=new, expect=403)

    def test_students_see_their_tutor(self):
        def tutor_of(user):
            return self.call('GET', 'auth/me/', user)['user']['tutor']

        self.assertEqual(tutor_of(self.student), {'name': 'Curator', 'telegram': ''})
        self.assertIsNone(tutor_of(self.other_group))
        self.assertIsNone(tutor_of(self.make_user('none@example.com')))
        for text in ('@Tutor_1', 'https://t.me/Tutor_1', ' t.me/Tutor_1/ '):
            self.ask(self.curator, ['I40D'], telegram=text)
            self.assertEqual(tutor_of(self.student)['telegram'], 'Tutor_1')
        for text in ('+998901234567', 'https://example.com/tutor', 'a b c d'):
            self.refuse('telegram_invalid', 'PUT', 'cabinet/tutor/', self.curator, {'groups': ['I40D'], 'telegram': text})
        # Not sent: stays. Empty: removed.
        self.ask(self.curator, ['I40D'])
        self.assertEqual(tutor_of(self.student)['telegram'], 'Tutor_1')
        self.ask(self.curator, ['I40D'], telegram='')
        self.assertEqual(tutor_of(self.student)['telegram'], '')

        AEMUser.objects.filter(id=self.curator.id).update(is_active=False)
        self.assertIsNone(tutor_of(self.student))
        self.assertEqual(self.call('GET', 'cabinet/tutor/', self.student)['taken'], [])

    def test_only_super_admins_appoint(self):
        plain = self.make_user('plain@example.com', role=AEMUser.Roles.ADMIN)
        for user in (plain, self.teacher, self.student):
            self.appoint(user, {'teacher_name': 'Lee S.', 'curator_groups': ['K26A']}, by=user, expect=403)

    def test_database_refuses_two_people_as_one_professor(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            self.make_user('second@example.com', teacher_name='Karimov A.', teacher_confirmed_at=self.now)

    def test_schema_can_be_repaired_at_any_time(self):
        self.assertTrue(ensure_core_schema())
        self.call('GET', 'auth/me/', self.teacher)


class SignedOutTests(CabinetTestCase):
    def test_sign_in_is_required(self):
        for path in ('cabinet/', 'cabinet/feed/', 'cabinet/groups/I40D/', 'cabinet/tutor/'):
            self.assertEqual(self.client.get(f'/api/{path}').status_code, 401)
