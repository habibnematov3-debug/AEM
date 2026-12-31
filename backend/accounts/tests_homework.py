from datetime import timedelta
from unittest.mock import patch

from django.test import override_settings
from django.utils import timezone

from .models import GroupPost, TaskAnswer, TaskAnswerFile
from .tests_cabinet import TODAY, CabinetTestCase


@override_settings(AEM_SUPABASE_URL='https://files.example.com', AEM_SUPABASE_SERVICE_KEY='key')
class HomeworkTests(CabinetTestCase):
    def setUp(self):
        super().setUp()
        patcher = patch(
            'accounts.cabinet_files._storage_request',
            side_effect=lambda path, payload, method='POST': {'url': f'/{path}?token=t'},
        )
        self.storage = patcher.start()
        self.addCleanup(patcher.stop)
        self.post = self.give()

    def give(self, expect=201, **changes):
        data = self.task(**{'takes_answers': True, **changes})
        return self.call('POST', 'cabinet/posts/', self.teacher, data, expect)['post']

    def upload(self, user=None, name='answer.pdf', post=None):
        data = {'name': name, 'size': 900, 'task_id': (post or self.post)['id']}
        path = self.call('POST', 'cabinet/files/', user or self.student, data)['path']
        return {'name': name, 'size': 900, 'path': path}

    @property
    def path(self):
        return f'cabinet/posts/{self.post["id"]}/answers/'

    def hand_in(self, user=None, **data):
        return self.call('PUT', self.path, user or self.student, data or {'note': 'Done'})['answer']

    def grade(self, answer, grade=90, feedback='', **changes):
        data = {'grade': grade, 'feedback': feedback, 'submitted_at': answer['submitted_at'], **changes}
        return self.call('PUT', f'cabinet/answers/{answer["id"]}/', self.teacher, data)['answer']

    def feed(self, user=None):
        return self.call('GET', 'cabinet/feed/', user or self.student)['posts'][0]

    def deleted_files(self):
        calls = [call for call in self.storage.call_args_list if call.kwargs.get('method') == 'DELETE']
        return [path for call in calls for path in call.args[1]['prefixes']]

    def test_student_hands_in_and_the_professor_grades(self):
        self.assertIsNone(self.feed()['answer'])
        answer = self.hand_in(note='See the file', files=[self.upload()])
        self.assertEqual((answer['grade'], answer['is_late'], answer['is_checked']), (None, False, False))
        self.assertNotIn('path', answer['files'][0])

        home = self.call('GET', 'cabinet/', self.teacher)['posts'][0]
        self.assertEqual(home['answers'], {'total': 2, 'handed_in': 1, 'waiting': 1})
        students = self.call('GET', self.path, self.teacher)['students']
        self.assertEqual([(row['name'], bool(row['answer'])) for row in students], [('Advanced', False), ('Student', True)])

        self.grade(students[1]['answer'], 85, 'Good work')
        mine = self.feed()['answer']
        self.assertEqual((mine['grade'], mine['feedback'], mine['is_checked']), (85, 'Good work', True))
        self.assertEqual(self.notices(self.student)[-1], 'Bahoyingiz 100 dan 85: Sorting')
        self.assertEqual(self.call('GET', 'cabinet/', self.teacher)['posts'][0]['answers']['waiting'], 0)
        # Nobody else in the group learns about it.
        self.assertIsNone(self.feed(self.advanced)['answer'])
        self.assertEqual(self.notices(self.advanced), ['Новое задание: Sorting'])

    def test_answer_can_be_replaced_until_it_is_graded(self):
        first, second = self.upload(), self.upload(name='extra.jpg')
        answer = self.hand_in(files=[first, second])
        keep = {'id': answer['files'][0]['id']}
        newer = self.hand_in(note='Corrected', files=[keep, self.upload(name='new.docx')])
        self.assertEqual(newer['id'], answer['id'])
        self.assertEqual([file['name'] for file in newer['files']], ['answer.pdf', 'new.docx'])
        self.assertEqual(self.deleted_files(), [second['path']])

        # A grade for the version the professor had open is refused.
        data = {'grade': 50, 'submitted_at': answer['submitted_at']}
        self.refuse('answer_changed', 'PUT', f'cabinet/answers/{answer["id"]}/', self.teacher, data, 409)
        for wrong in (None, 'yesterday', '2026-99-99T00:00:00Z'):
            self.refuse('answer_changed', 'PUT', f'cabinet/answers/{answer["id"]}/', self.teacher, {'grade': 5, 'submitted_at': wrong}, 409)
        self.grade(newer)
        self.refuse('already_graded', 'PUT', self.path, self.student, {'note': 'Again'}, 409)

    def test_a_comment_without_a_grade_asks_for_a_new_version(self):
        answer = self.grade(self.hand_in(), None, 'Add the second page')
        self.assertEqual(self.notices(self.student)[-1], 'Vazifangizga izoh: Sorting')
        self.assertTrue(answer['is_checked'])
        newer = self.hand_in(note='Two pages')
        self.assertEqual((newer['is_checked'], newer['feedback']), (False, 'Add the second page'))
        self.assertEqual(self.call('GET', 'cabinet/', self.teacher)['posts'][0]['answers']['waiting'], 1)

    def test_grades_are_whole_numbers_to_100(self):
        answer = self.hand_in()
        path, version = f'cabinet/answers/{answer["id"]}/', {'submitted_at': answer['submitted_at']}
        for grade in (-1, 101, 5.5, '90', True):
            self.refuse('grade_invalid', 'PUT', path, self.teacher, {**version, 'grade': grade})
        self.refuse('grade_required', 'PUT', path, self.teacher, {**version, 'grade': None, 'feedback': ' '})
        self.assertEqual(self.grade(answer, 0)['grade'], 0)
        # Saving the same grade again tells the student nothing new.
        count = len(self.notices(self.student))
        self.grade(answer, 0)
        self.assertEqual(len(self.notices(self.student)), count)
        self.assertEqual(self.grade(answer, 100)['grade'], 100)

    def test_late_answers_are_marked_by_the_present_due_date(self):
        self.hand_in()
        GroupPost.objects.update(due_on=TODAY - timedelta(days=1))
        self.assertTrue(self.feed()['answer']['is_late'])
        # Late homework is still accepted.
        self.assertTrue(self.hand_in(self.advanced)['is_late'])
        GroupPost.objects.update(due_on=TODAY)
        self.assertFalse(self.feed()['answer']['is_late'])

    def test_the_day_ends_in_tashkent(self):
        answer = self.hand_in()
        midnight = timezone.localtime().replace(hour=0, minute=30)
        TaskAnswer.objects.filter(id=answer['id']).update(submitted_at=midnight)
        GroupPost.objects.update(due_on=TODAY - timedelta(days=1))
        self.assertTrue(self.feed()['answer']['is_late'])

    def test_only_students_it_was_given_to_hand_in(self):
        for user in (self.other_group, self.curator, self.teacher):
            self.refuse('task_not_found', 'PUT', self.path, user, {'note': 'Mine'}, 404)
            self.refuse('task_not_found', 'POST', 'cabinet/files/', user, {'name': 'a.pdf', 'size': 5, 'task_id': self.post['id']}, 404)
        self.refuse('answer_required', 'PUT', self.path, self.student, {'note': '  ', 'files': []})
        plain = self.give(takes_answers=False)
        self.refuse('task_not_found', 'PUT', f'cabinet/posts/{plain["id"]}/answers/', self.student, {'note': 'x'}, 404)

    def test_answers_are_private(self):
        answer = self.hand_in(files=[self.upload()])
        path = f'cabinet/answers/files/{answer["files"][0]["id"]}/'
        self.assertIn('download=answer.pdf', self.call('GET', path, self.student)['url'])
        self.call('GET', path, self.teacher)
        for user in (self.advanced, self.curator, self.admin):
            self.call('GET', path, user, expect=404)
            self.call('GET', self.path, user, expect=404)
        data = {'grade': 100, 'submitted_at': answer['submitted_at']}
        for user in (self.student, self.curator, self.admin):
            self.refuse('teacher_only', 'PUT', f'cabinet/answers/{answer["id"]}/', user, data, 403)
        other = self.make_user('lee@example.com', teacher_name='Lee S.', teacher_confirmed_at=self.now)
        self.refuse('answer_not_found', 'PUT', f'cabinet/answers/{answer["id"]}/', other, data, 404)

    def test_only_own_uploads_for_homework_can_be_attached(self):
        theirs = self.upload(self.advanced)
        for path in (theirs['path'], f'posts/{self.student.id}/{"a" * 24}.pdf', f'answers/{self.student.id}/../x.pdf'):
            self.refuse('invalid', 'PUT', self.path, self.student, {'files': [{**theirs, 'path': path}]})
        file = self.upload()
        self.assertRegex(file['path'], rf'^answers/{self.student.id}/')
        self.hand_in(files=[file])
        second = self.give(title='Trees')
        self.refuse('invalid', 'PUT', f'cabinet/posts/{second["id"]}/answers/', self.student, {'files': [file]})

    def test_a_student_who_leaves_the_group_stays_on_the_list(self):
        self.hand_in()
        self.student.study_group = 'M10B'
        self.student.save()
        rows = self.call('GET', self.path, self.teacher)['students']
        self.assertEqual([(row['name'], row['group']) for row in rows], [('Advanced', 'I40D'), ('Student', 'I40D')])
        answers = self.call('GET', 'cabinet/', self.teacher)['posts'][0]['answers']
        self.assertEqual(answers, {'total': 2, 'handed_in': 1, 'waiting': 1})

    def test_handing_in_is_not_switched_off_under_answers(self):
        path = f'cabinet/posts/{self.post["id"]}/'
        self.assertFalse(self.call('PUT', path, self.teacher, self.task(takes_answers=False))['post']['takes_answers'])
        self.call('PUT', path, self.teacher, self.task(takes_answers=True))
        self.hand_in()
        self.assertTrue(self.call('PUT', path, self.teacher, self.task(takes_answers=False))['post']['takes_answers'])

    def test_deleting_homework_deletes_what_was_handed_in(self):
        file = self.upload()
        self.hand_in(files=[file])
        self.call('DELETE', f'cabinet/posts/{self.post["id"]}/', self.teacher, expect=204)
        self.assertFalse(TaskAnswer.objects.exists() or TaskAnswerFile.objects.exists())
        self.assertEqual(self.deleted_files(), [file['path']])

    def test_sign_in_is_required(self):
        self.assertEqual(self.client.get(f'/api/{self.path}').status_code, 401)
