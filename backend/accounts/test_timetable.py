from datetime import date
from unittest.mock import patch

from django.core.cache import cache
from django.test import SimpleTestCase

from . import timetable
from .timetable import normalize_timetable, parse_end_date, parse_room


def table(name, *rows):
    return {'id': name, 'data_rows': list(rows)}


def edupage_timetable(cards=None, validity=''):
    """A tiny timetable in the shape EduPage sends."""
    return {
        'dbiAccessorRes': {
            'tables': [
                table('globals', {'settings': {'m_strDateBellowTimeTable': validity}}),
                table(
                    'periods',
                    {'period': '1', 'starttime': '08:30', 'endtime': '09:45'},
                    {'period': '2', 'starttime': '10:00', 'endtime': '11:15'},
                    {'period': '3', 'starttime': '11:30', 'endtime': '12:45'},
                ),
                table('subjects', {'id': 's1', 'name': 'English 1   '}, {'id': 's2', 'name': 'Design Studio'}),
                table('teachers', {'id': 't1', 'short': 'Teacher One'}),
                table('classes', {'id': 'c1', 'name': 'I26A'}, {'id': 'c2', 'name': 'I26B'}),
                table(
                    'classrooms',
                    {'id': 'r1', 'short': 'A-203 ', 'name': 'LANG 203-A (18)'},
                    {'id': 'r2', 'short': 'E-DS_101_1', 'name': 'DS_101_1-E'},
                ),
                table(
                    'groups',
                    {'id': 'g1', 'name': 'Int', 'classid': 'c1', 'entireclass': False},
                    {'id': 'g3', 'name': 'Adv', 'classid': 'c1', 'entireclass': False},
                    {'id': 'g4', 'name': 'Group 1', 'classid': 'c1', 'entireclass': False},
                    {'id': 'g2', 'name': 'Entire class', 'classid': 'c2', 'entireclass': True},
                ),
                table(
                    'divisions',
                    {'classid': 'c1', 'groupids': ['g3', 'g1']},
                    {'classid': 'c1', 'groupids': ['g4']},
                    {'classid': 'c2', 'groupids': ['g2']},
                ),
                table(
                    'lessons',
                    {
                        'id': 'l1', 'subjectid': 's1', 'teacherids': ['t1'], 'classids': ['c1', 'c2'],
                        'groupids': ['g1', 'g2'], 'durationperiods': 1,
                    },
                    {
                        'id': 'l2', 'subjectid': 's2', 'teacherids': [], 'classids': ['c2'],
                        'groupids': ['g2'], 'durationperiods': 6,
                    },
                ),
                table('cards', *(cards if cards is not None else [
                    {'lessonid': 'l2', 'period': '2', 'days': '00010', 'classroomids': ['r2']},
                    {'lessonid': 'l1', 'period': '1', 'days': '10100', 'classroomids': ['r1']},
                    {'lessonid': 'l1', 'period': '', 'days': '', 'classroomids': []},
                ])),
            ],
        },
    }


SUMMARY = {'tt_num': '154', 'text': 'Fall V5 (20/11 - 17/12/2026)', 'datefrom': '2026-11-20', 'hidden': False}


class TimetableShapeTests(SimpleTestCase):
    def test_end_date_is_read_from_the_title(self):
        self.assertEqual(parse_end_date('Fall V5 (20/11 - 17/12/2026)'), date(2026, 12, 17))
        self.assertEqual(parse_end_date('Validity: 20/11/2026-17/12/2026'), date(2026, 12, 17))
        self.assertIsNone(parse_end_date('Fall V5 (20/11 - ?)'))
        self.assertIsNone(parse_end_date('Fall (1/2 - 31/2/2027)'))
        self.assertIsNone(parse_end_date(None))

    def test_rooms_get_a_building_a_short_name_and_seats(self):
        self.assertEqual(parse_room('A-208', 'BIG 208-A (55)'), {'name': 'A-208', 'block': 'A', 'seats': 55})
        self.assertEqual(parse_room('B-203 ', 'LANG 203-B (32) '), {'name': 'B-203', 'block': 'B', 'seats': 32})
        self.assertEqual(parse_room('F-201 ', 'CONF201-F '), {'name': 'F-201', 'block': 'F', 'seats': None})
        self.assertEqual(parse_room('C-CONFERENCE HAL', 'CONFERENCE HALL-C')['name'], 'Conference hall (C)')
        self.assertEqual(
            parse_room('F-DS_101_1', 'DS_101_1-F (24)'), {'name': 'DS 101-1 (F)', 'block': 'F', 'seats': 24},
        )
        self.assertEqual(parse_room('Online', 'Online'), {'name': 'Online', 'block': '', 'seats': None})

    def test_lessons_are_flat_and_sorted(self):
        result = normalize_timetable(SUMMARY, edupage_timetable())
        self.assertEqual((result['title'], result['from'], result['to']), ('Fall V5', '2026-11-20', '2026-12-17'))
        self.assertFalse(result['is_exam'])
        # The card that is not placed on any day is left out.
        self.assertEqual([(item['day'], item['subject']) for item in result['lessons']], [
            (0, 'English 1'), (2, 'English 1'), (3, 'Design Studio'),
        ])
        english, _, studio = result['lessons']
        self.assertEqual(english['groups'], [{'name': 'I26A', 'part': 'Int'}, {'name': 'I26B', 'part': ''}])
        self.assertEqual((english['teachers'], english['rooms']), (['Teacher One'], ['A-203']))
        # A long lesson never runs past the last period of the day.
        self.assertEqual((studio['first'], studio['last']), (2, 3))
        # Only divisions with lessons of their own are offered as a choice.
        self.assertEqual(result['groups'], [{'name': 'I26A', 'parts': [['Adv', 'Int']]}, {'name': 'I26B', 'parts': []}])

    def test_end_date_falls_back_to_the_note_under_the_timetable(self):
        summary = {**SUMMARY, 'text': 'Fall V5 Final exam'}
        result = normalize_timetable(summary, edupage_timetable(validity='Validity: 18/12/2026-25/12/2026'))
        self.assertEqual(result['to'], '2026-12-25')
        self.assertTrue(result['is_exam'])


class TimetableEndpointTests(SimpleTestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

    def edupage(self, *summaries, default='154'):
        def answer(path, args):
            if path.startswith('ttviewer'):
                return {'regular': {'default_num': default, 'timetables': list(summaries)}}
            return edupage_timetable()

        return patch.object(timetable, '_post', side_effect=answer)

    def test_everyone_can_read_it_and_the_answer_is_cached(self):
        with self.edupage(SUMMARY) as post:
            first = self.client.get('/api/timetable/')
            second = self.client.get('/api/timetable/')
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json()['timetables'][0]['id'], '154')
        self.assertIn('s-maxage=3600', first['Cache-Control'])
        self.assertFalse(first.cookies)
        self.assertEqual(second.json(), first.json())
        self.assertEqual(post.call_count, 2)

    def test_hidden_timetables_are_left_out_and_open_ones_end_before_the_next(self):
        older = {**SUMMARY, 'tt_num': '149', 'hidden': True}
        open_ended = {**SUMMARY, 'tt_num': '150', 'text': 'Fall V4', 'datefrom': '2026-10-01'}
        with self.edupage(older, SUMMARY, open_ended):
            timetables = self.client.get('/api/timetable/').json()['timetables']
        self.assertEqual([item['id'] for item in timetables], ['150', '154'])
        self.assertEqual(timetables[0]['to'], '2026-11-19')

    def test_no_timetable_published(self):
        with self.edupage():
            response = self.client.get('/api/timetable/')
        self.assertEqual((response.status_code, response.json()), (200, {'timetables': []}))

    def test_edupage_down(self):
        with patch.object(timetable, '_post', side_effect=TimeoutError), self.assertLogs('accounts.views', 'ERROR'):
            response = self.client.get('/api/timetable/')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response['Cache-Control'], 'no-store')

    def test_last_good_copy_is_used_while_edupage_is_down(self):
        with self.edupage(SUMMARY):
            good = self.client.get('/api/timetable/').json()
        cache.delete(timetable.FRESH_KEY)
        with patch.object(timetable, '_post', side_effect=KeyError('r')):
            response = self.client.get('/api/timetable/')
        self.assertEqual((response.status_code, response.json()), (200, good))
