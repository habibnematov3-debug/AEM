from datetime import timedelta

from django.core import mail
from django.test import override_settings
from django.utils import timezone

from .models import AEMUser, GroupPost, GroupPostRead, Notification
from .tests_cabinet import TODAY, TUESDAY, CabinetTestCase


class TutorHomeTests(CabinetTestCase):
    def send(self, **changes):
        data = {'kind': 'message', 'title': 'Meeting', 'body': 'Room A-201', 'audience': [{'name': 'I40D'}], **changes}
        return self.call('POST', 'cabinet/posts/', self.curator, data, 201)['post']

    def read(self, user, *ids):
        self.call('POST', 'cabinet/feed/read/', user, {'ids': list(ids)}, 204)

    def readers(self, post, method='GET'):
        return self.call(method, f'cabinet/posts/{post["id"]}/readers/', self.curator)

    def home(self):
        return self.call('GET', 'cabinet/home/', self.curator)

    def make_older(self, post, **fields):
        GroupPost.objects.filter(id=post['id']).update(**fields)

    def test_tutor_sees_who_has_opened_a_message(self):
        post = self.send()
        self.assertEqual(post['reads'], {'total': 2, 'seen': 0, 'can_remind': True})
        self.assertFalse(self.call('GET', 'cabinet/feed/', self.student)['posts'][0]['is_read'])
        self.read(self.student, post['id'])
        self.read(self.student, post['id'])
        self.assertTrue(self.call('GET', 'cabinet/feed/', self.student)['posts'][0]['is_read'])
        self.assertFalse(self.call('GET', 'cabinet/feed/', self.advanced)['posts'][0]['is_read'])
        result = self.readers(post)
        self.assertEqual([(row['name'], bool(row['read_at'])) for row in result['students']], [('Advanced', False), ('Student', True)])
        self.assertEqual(result['reads'], {'total': 2, 'seen': 1, 'can_remind': True})
        self.assertEqual(self.call('GET', 'cabinet/', self.curator)['posts'][0]['reads']['seen'], 1)

    def test_only_a_reader_counts_and_only_the_author_looks(self):
        post = self.send()
        for user in (self.other_group, self.curator, self.teacher):
            self.read(user, post['id'])
        self.assertFalse(GroupPostRead.objects.exists())
        self.call('POST', 'cabinet/feed/read/', self.student, {'ids': 'all'}, 400)
        for user in (self.student, self.teacher):
            self.call('GET', f'cabinet/posts/{post["id"]}/readers/', user, expect=404)
            self.call('POST', f'cabinet/posts/{post["id"]}/readers/', user, expect=404)

    def test_message_from_before_keeps_no_readers(self):
        post = self.send()
        self.make_older(post, tracks_reads=False, created_at=timezone.now() - timedelta(days=3))
        self.assertTrue(self.call('GET', 'cabinet/feed/', self.student)['posts'][0]['is_read'])
        self.assertIsNone(self.call('GET', 'cabinet/', self.curator)['posts'][0]['reads'])
        self.assertIsNone(self.readers(post)['reads'])
        self.call('POST', f'cabinet/posts/{post["id"]}/readers/', self.curator, expect=400)
        self.assertEqual(self.home()['students'], [])

    @override_settings(AEM_EMAIL_ENABLED=True)
    def test_reminds_those_who_have_not_opened_it_once_a_day(self):
        post = self.send()
        self.read(self.student, post['id'])
        mail.outbox.clear()
        result = self.readers(post, 'POST')
        self.assertEqual((result['reminded'], result['reads']['can_remind']), (1, False))
        self.assertEqual(self.notices(self.advanced)[-1], 'Вы ещё не открыли: Meeting')
        self.assertEqual(self.notices(self.student), ['Tutordan: Meeting'])
        self.assertEqual([message.bcc for message in mail.outbox], [[self.advanced.email]])
        self.assertEqual(self.readers(post, 'POST')['reminded'], 0)
        self.make_older(post, reminded_on=TODAY - timedelta(days=1))
        self.assertEqual(self.readers(post, 'POST')['reminded'], 1)
        self.read(self.advanced, post['id'])
        self.make_older(post, reminded_on=None)
        self.assertEqual(self.readers(post, 'POST')['reminded'], 0)
        self.assertEqual(Notification.objects.filter(user=self.advanced).count(), 3)

    def test_home_lists_students_who_need_a_word(self):
        task = self.call('POST', 'cabinet/posts/', self.teacher, self.task(takes_answers=True), 201)['post']
        self.call('PUT', f'cabinet/posts/{task["id"]}/answers/', self.student, {'note': 'Done'})
        post = self.send()
        self.read(self.student, post['id'])
        # Nothing is late yet.
        self.assertEqual(self.home()['students'], [])

        self.make_older(task, due_on=TODAY - timedelta(days=1))
        self.make_older(post, created_at=timezone.now() - timedelta(days=2))
        [row] = self.home()['students']
        self.assertEqual((row['name'], row['group'], row['email']), ('Advanced', 'I40D', self.advanced.email))
        self.assertEqual([item['title'] for item in row['missed']], ['Sorting'])
        self.assertEqual(row['unseen'], [{'title': 'Meeting'}])
        self.assertNotIn('grade', str(row))

        self.make_older(task, due_on=TODAY - timedelta(days=31))
        self.make_older(post, created_at=timezone.now() - timedelta(days=31))
        self.assertEqual(self.home()['students'], [])

    def test_home_counts_new_members_and_open_surveys(self):
        AEMUser.objects.filter(id=self.student.id).update(group_confirmed_at=self.now)
        home = self.home()
        self.assertEqual(home['groups'], [{'name': 'I40D', 'students': 2, 'unconfirmed': 1}])
        self.assertEqual((home['surveys'], home['changes']), ([], []))
        for user in (self.student, self.teacher):
            self.call('GET', 'cabinet/home/', user, expect=403)

    def test_home_has_todays_changes_of_the_groups(self):
        for lesson_date, expected in ((TODAY, 1), (TUESDAY, 0)):
            GroupPost.objects.all().delete()
            post = GroupPost.objects.create(
                author=self.teacher, kind='change', subject='English', lesson_date=lesson_date,
                change={'type': 'cancelled', 'lesson': {'start': '09:00', 'end': '09:50'}, 'to': None}, tracks_reads=True,
            )
            post.audience.create(group_name='I40D')
            self.assertEqual(len(self.home()['changes']), expected)
