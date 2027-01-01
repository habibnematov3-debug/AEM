"""Studies in the admin panel: professors, groups and the state of the timetable."""

from datetime import timedelta
from unittest.mock import patch

from django.core.cache import cache
from django.utils import timezone

from .models import TimetableCopy
from .tests_cabinet import TIMETABLE, CabinetTestCase


class StudyTests(CabinetTestCase):
    def setUp(self):
        super().setUp()
        cache.clear()
        self.addCleanup(cache.clear)
        self.copy([TIMETABLE])

    def copy(self, timetables, **age):
        TimetableCopy.objects.update_or_create(
            id=1, defaults={'timetables': timetables, 'fetched_at': timezone.now() - timedelta(**age)},
        )

    def study(self):
        return self.call('GET', 'admin/study/', self.admin)

    def problems(self):
        return self.study()['timetable']['problems']

    def test_only_super_admins(self):
        plain = self.make_user('plain@example.com', role='admin')
        for user in (self.student, self.teacher, plain):
            self.call('GET', 'admin/study/', user, expect=403)
            with patch('accounts.study_views.refresh_timetables') as refresh:
                self.call('POST', 'admin/timetable/refresh/', user, expect=403)
            refresh.assert_not_called()

    def test_professors_and_what_they_sent(self):
        self.call('POST', 'cabinet/posts/', self.teacher, self.task(), 201)
        study = self.study()
        karimov = next(item for item in study['teachers'] if item['name'] == 'Karimov A.')
        self.assertTrue(karimov['in_timetable'])
        self.assertEqual(
            karimov['subjects'],
            [{'name': 'Algorithms', 'groups': ['I40D', 'K26A']}, {'name': 'English', 'groups': ['I40D Int']}],
        )
        sent = study['sent'][str(self.teacher.id)]
        self.assertEqual((sent['tasks'], sent['files']), (1, 0))

    def test_a_professor_who_left_the_timetable_is_still_listed(self):
        self.make_user('gone@example.com', teacher_name='Gone G.', teacher_confirmed_at=self.now)
        gone = next(item for item in self.study()['teachers'] if item['name'] == 'Gone G.')
        self.assertEqual((gone['in_timetable'], gone['subjects']), (False, []))

    def test_groups_count_their_students(self):
        self.student.group_confirmed_at = self.now
        self.student.save(update_fields=['group_confirmed_at'])
        groups = {item['name']: (item['students'], item['confirmed']) for item in self.study()['groups']}
        self.assertEqual(groups, {'I40D': (2, 1), 'K26A': (0, 0), 'M10B': (1, 0)})

    def test_problems(self):
        self.assertEqual(self.problems(), [])
        self.copy([TIMETABLE], hours=4)
        self.assertEqual(self.problems(), ['stale'])
        self.assertEqual(self.call('GET', 'admin/dashboard/', self.admin)['timetable_problems'], 1)
        with patch('accounts.cabinet.get_timetables', return_value=[{**TIMETABLE, 'is_exam': True}]):
            self.copy([TIMETABLE])
            self.assertEqual(self.problems(), ['only_exams'])
        TimetableCopy.objects.all().delete()
        self.assertEqual(self.problems(), ['stale', 'empty'])

    def test_refresh(self):
        path = 'admin/timetable/refresh/'
        with patch('accounts.timetable.fetch_timetables', return_value=[TIMETABLE]):
            self.copy([TIMETABLE], hours=4)
            self.assertEqual(self.call('POST', path, self.admin)['timetable']['problems'], [])
        with (
            patch('accounts.timetable.fetch_timetables', side_effect=TimeoutError),
            self.assertLogs('accounts.study_views', 'WARNING'),
        ):
            self.refuse('edupage_down', 'POST', path, self.admin, expect=502)
        self.assertEqual(len(self.study()['groups']), 3)
