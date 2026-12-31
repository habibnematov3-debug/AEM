from datetime import timedelta
from unittest.mock import patch

from django.core import mail
from django.db import connection
from django.test import override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from . import surveys
from .models import AdminAuditLog, AEMUser, Notification, Survey, SurveyAnswer, SurveyParticipant
from .tests_cabinet import TODAY, CabinetTestCase
from .timetable import TimetableUnavailable

FOOD = {
    'id': 'food',
    'type': 'choice',
    'text': 'Do you eat in the canteen?',
    'required': True,
    'multiple': False,
    'other': True,
    'options': [{'id': 'yes', 'text': 'Yes'}, {'id': 'no', 'text': 'No'}],
}
WHY = {
    'id': 'why',
    'type': 'text',
    'text': 'Why not?',
    'required': True,
    'show_if': {'question': 'food', 'option': 'no'},
}
TASTE = {'id': 'taste', 'type': 'rating', 'text': 'How does it taste?', 'required': False, 'low': 'Bad', 'high': 'Great'}
QUESTIONS = [FOOD, WHY, TASTE]


def picked(*options, other=''):
    return {'picked': list(options), 'other': other}


YES = {'food': picked('yes'), 'taste': 5}


class SurveyTestCase(CabinetTestCase):
    def data(self, **values):
        return {
            'role': 'curator',
            'title': 'Canteen',
            'questions': QUESTIONS,
            'audience': [{'name': 'I40D'}],
            'closes_on': (TODAY + timedelta(days=5)).isoformat(),
            'publish': True,
            **values,
        }

    def send(self, user=None, **values):
        survey = self.call('POST', 'surveys/staff/', user or self.curator, self.data(**values), 201)['survey']
        return Survey.objects.get(id=survey['id'])

    def ask_university(self, **values):
        return self.send(self.admin, role='admin', is_for_all=True, audience=[], **values)

    def answer(self, survey, user, answers=None):
        return self.call('POST', f'surveys/{survey.id}/', user, {'answers': answers or YES}, 201)['survey']

    def refuse_answer(self, code, survey, user, answers=None, expect=400):
        self.refuse(code, 'POST', f'surveys/{survey.id}/', user, {'answers': YES if answers is None else answers}, expect)

    def staff(self, survey, user, path='', method='GET', data=None, expect=200):
        return self.call(method, f'surveys/staff/{survey.id}/{path}', user, data, expect)

    def waiting(self, user):
        return [item['id'] for item in self.call('GET', 'surveys/', user)['surveys'] if not item['is_answered']]

    def make_students(self, count, group='I40D'):
        return [self.make_user(f'{group.lower()}{number}@example.com', study_group=group) for number in range(count)]

    def end(self, survey):
        yesterday = TODAY - timedelta(days=1)
        Survey.objects.filter(id=survey.id).update(closes_on=yesterday, published_at=timezone.now() - timedelta(days=5))
        survey.refresh_from_db()


class SendingTests(SurveyTestCase):
    def test_curator_asks_their_own_group(self):
        survey = self.send()
        self.assertEqual(self.waiting(self.student), [survey.id])
        self.assertEqual(self.waiting(self.other_group), [])
        notice = Notification.objects.get(user=self.student)
        self.assertEqual((notice.title, notice.link_url), ('Yangi so‘rovnoma: Canteen', f'/surveys/{survey.id}'))
        self.assertFalse(Notification.objects.filter(user=self.other_group).exists())

    def test_nobody_asks_other_groups(self):
        self.refuse('not_your_group', 'POST', 'surveys/staff/', self.curator, self.data(audience=[{'name': 'M10B'}]), 403)
        teacher = self.data(role='teacher', audience=[{'name': 'M10B'}])
        self.refuse('not_your_group', 'POST', 'surveys/staff/', self.teacher, teacher, 403)

    def test_role_must_be_real(self):
        for user, role in ((self.student, 'curator'), (self.curator, 'admin'), (self.curator, 'teacher'), (self.admin, 'x')):
            self.refuse('not_allowed', 'POST', 'surveys/staff/', user, self.data(role=role), 403)
        plain_admin = self.make_user('events@example.com', role=AEMUser.Roles.ADMIN)
        self.refuse('not_allowed', 'POST', 'surveys/staff/', plain_admin, self.data(role='admin', is_for_all=True), 403)

    def test_only_the_university_asks_everybody(self):
        self.refuse('groups_required', 'POST', 'surveys/staff/', self.curator, self.data(audience=[], is_for_all=True))
        survey = self.ask_university()
        for user in (self.student, self.other_group):
            self.assertEqual(self.waiting(user), [survey.id])
        # No group, not a student.
        self.assertEqual(self.waiting(self.teacher), [])
        self.assertEqual(AdminAuditLog.objects.get().action, 'survey_sent')

    def test_half_of_a_group(self):
        survey = self.send(self.teacher, role='teacher', audience=[{'name': 'I40D', 'part': 'Int'}])
        self.assertEqual(self.waiting(self.student), [survey.id])
        self.assertEqual(self.waiting(self.advanced), [])
        self.refuse_answer('not_for_you', survey, self.advanced, expect=403)

    def test_student_who_joins_later_is_asked_too(self):
        survey = self.send()
        self.assertEqual(self.waiting(self.make_students(1)[0]), [survey.id])

    def test_what_a_survey_needs(self):
        day = (TODAY - timedelta(days=1)).isoformat()
        empty_option = {**FOOD, 'other': False, 'options': [{'id': 'a', 'text': 'A'}, {'id': 'b', 'text': ''}]}
        later = {**TASTE, 'show_if': {'question': 'food', 'option': 'yes'}}
        for code, values in (
            ('title_required', {'title': ' '}),
            ('questions_required', {'questions': []}),
            ('question_text_required', {'questions': [{**TASTE, 'text': ''}]}),
            ('options_required', {'questions': [{**FOOD, 'other': False, 'options': FOOD['options'][:1]}]}),
            ('options_required', {'questions': [empty_option]}),
            ('condition', {'questions': [later, FOOD]}),
            ('invalid', {'questions': [TASTE, TASTE]}),
            ('groups_required', {'audience': []}),
            ('closing_required', {'closes_on': ''}),
            ('closing_passed', {'closes_on': day}),
        ):
            with self.subTest(code=code, values=values):
                self.refuse(code, 'POST', 'surveys/staff/', self.curator, self.data(**values))
        self.assertFalse(Survey.objects.exists())

    def test_draft_may_be_incomplete_and_nobody_sees_it(self):
        draft = self.send(publish=False, title='', closes_on=None, audience=[], questions=[{**FOOD, 'text': '', 'options': []}])
        self.assertEqual(draft.state, 'draft')
        self.assertEqual(self.waiting(self.student), [])
        self.call('GET', f'surveys/{draft.id}/', self.student, expect=404)
        self.staff(draft, self.admin, expect=404)
        detail = self.staff(draft, self.curator, method='PUT', data=self.data())['survey']
        self.assertEqual((detail['state'], detail['asked']), ('open', 2))
        self.assertEqual(Notification.objects.filter(user=self.student).count(), 1)

    def test_timetable_down(self):
        self.timetables.side_effect = TimetableUnavailable('down')
        teacher = self.data(role='teacher')
        self.refuse('timetable_unavailable', 'POST', 'surveys/staff/', self.teacher, teacher, 503)
        # Curators' groups are in the database.
        self.send()


class AnsweringTests(SurveyTestCase):
    def test_answer(self):
        survey = self.send()
        page = self.call('GET', f'surveys/{survey.id}/', self.student)['survey']
        self.assertEqual((len(page['questions']), page['is_answered']), (3, False))
        self.assertEqual(page['group_progress'], {'group': 'I40D', 'answered': 0, 'asked': 2})
        page = self.answer(survey, self.student)
        self.assertEqual(page['group_progress'], {'group': 'I40D', 'answered': 1, 'asked': 2})
        self.assertTrue(page['is_answered'])
        self.assertEqual(self.waiting(self.student), [])
        self.assertIsNotNone(Notification.objects.get(user=self.student).read_at)
        self.refuse_answer('already_answered', survey, self.student, expect=409)
        self.assertEqual(SurveyAnswer.objects.count(), 1)

    def test_answers_are_checked(self):
        survey = self.send()
        for code, answers, expect in (
            ('answer_required', {}, 400),
            ('answer_required', {'taste': 4}, 400),
            ('answer_required', {'food': picked('no')}, 400),
            ('answer_required', {'food': picked('no'), 'why': '  '}, 400),
            ('invalid', {'food': picked('yes', 'no'), 'why': 'x'}, 400),
            ('invalid', {'food': picked('yes', other='Sometimes')}, 400),
            ('invalid', {'food': picked('yes'), 'taste': 6}, 400),
            ('invalid', {'food': 'yes'}, 400),
            ('questions_changed', {'food': picked('maybe')}, 409),
            ('questions_changed', {**YES, 'old': 1}, 409),
        ):
            with self.subTest(answers=answers):
                self.refuse_answer(code, survey, self.student, answers, expect)
        self.assertFalse(SurveyParticipant.objects.exists())

    def test_answers_to_hidden_questions_are_dropped(self):
        survey = self.send()
        self.answer(survey, self.student, {**YES, 'why': 'typed, then changed their mind'})
        self.answer(survey, self.advanced, {'food': picked('no'), 'why': 'Expensive'})
        answers = [item.answers for item in SurveyAnswer.objects.all()]
        self.assertCountEqual(answers, [YES, {'food': picked('no'), 'why': 'Expensive'}])

    def test_who_cannot_answer(self):
        survey = self.send()
        self.refuse_answer('not_for_you', survey, self.other_group, expect=403)
        newcomer = self.make_user('new@example.com')
        self.refuse('group_needed', 'GET', f'surveys/{survey.id}/', newcomer, expect=403)
        self.end(survey)
        self.refuse_answer('survey_closed', survey, self.student, expect=409)
        self.refuse('survey_closed', 'GET', f'surveys/{survey.id}/', self.student, expect=409)
        self.assertEqual(self.waiting(self.student), [])

    def test_anonymous_answers_do_not_lead_to_the_person(self):
        survey = self.send(is_anonymous=True)
        self.answer(survey, self.student)
        answer = SurveyAnswer.objects.get()
        self.assertIsNone(answer.user_id)
        self.assertEqual({field.name for field in SurveyAnswer._meta.fields}, {'id', 'survey', 'user', 'group_name', 'answers'})
        person = SurveyParticipant.objects.get()
        self.assertEqual((person.user_id, person.answered_on), (self.student.id, TODAY))

    def test_answer_counts_in_the_group_it_was_given_in(self):
        survey = self.ask_university()
        self.answer(survey, self.student)
        AEMUser.objects.filter(id=self.student.id).update(study_group='M10B')
        groups = {item['group']: item for item in self.staff(survey, self.admin)['survey']['groups']}
        self.assertEqual((groups['I40D']['answered'], groups['I40D']['asked']), (1, 2))
        self.assertEqual((groups['M10B']['answered'], groups['M10B']['asked']), (0, 1))


class ChangingTests(SurveyTestCase):
    def test_questions_change_only_until_somebody_answers(self):
        survey = self.send()
        changed = self.data(questions=[{**FOOD, 'text': 'Is the canteen good?'}], title='Food')
        self.staff(survey, self.curator, method='PUT', data=changed)
        self.answer(survey, self.student, {'food': picked('yes')})
        self.refuse('already_answered_by_some', 'PUT', f'surveys/staff/{survey.id}/', self.curator, self.data(), 409)
        day = (TODAY + timedelta(days=9)).isoformat()
        detail = self.staff(survey, self.curator, method='PUT', data={**changed, 'title': 'Lunch', 'closes_on': day})['survey']
        self.assertEqual((detail['title'], detail['closes_on']), ('Lunch', day))

    def test_a_sent_survey_stays_as_anonymous_as_it_was(self):
        survey = self.send(is_anonymous=True)
        self.staff(survey, self.curator, method='PUT', data=self.data(is_anonymous=False, audience=[]))
        survey.refresh_from_db()
        self.assertTrue(survey.is_anonymous)
        self.assertEqual(survey.audience.count(), 1)

    def test_reopening(self):
        day = (TODAY + timedelta(days=3)).isoformat()
        named, anonymous = self.send(), self.send(is_anonymous=True)
        for survey in (named, anonymous):
            closed = self.staff(survey, self.curator, 'close/', 'POST')['survey']
            self.assertEqual((closed['state'], closed['closes_on']), ('closed', TODAY.isoformat()))
            self.refuse('survey_closed', 'POST', f'surveys/staff/{survey.id}/close/', self.curator, expect=409)
        self.assertEqual(self.staff(named, self.curator, method='PUT', data={'closes_on': day})['survey']['state'], 'open')
        # Nobody has seen anything yet, so this one can go on too, but not after five answers.
        self.staff(anonymous, self.curator, method='PUT', data={'closes_on': day})
        for user in self.make_students(5):
            self.answer(anonymous, user)
        self.assertFalse(self.staff(anonymous, self.curator, 'close/', 'POST')['survey']['can_reopen'])
        self.refuse('cannot_reopen', 'PUT', f'surveys/staff/{anonymous.id}/', self.curator, {'closes_on': day}, 409)

    def test_conclusion_reaches_those_who_answered(self):
        survey = self.send()
        self.answer(survey, self.student)
        self.staff(survey, self.curator, 'close/', 'POST')
        for _ in range(2):
            self.staff(survey, self.curator, method='PUT', data={'conclusion': 'A new menu from Monday.'})
        notice = Notification.objects.get(user=self.student, read_at__isnull=True)
        self.assertEqual((notice.title, notice.message), ('Javoblaringizdan keyin: Canteen', 'A new menu from Monday.'))
        self.assertFalse(Notification.objects.filter(user=self.advanced).exists())

    def test_deleting(self):
        survey = self.send()
        self.answer(survey, self.student)
        self.call('DELETE', f'surveys/staff/{survey.id}/', self.other_group, expect=404)
        self.call('DELETE', f'surveys/staff/{survey.id}/', self.curator, expect=204)
        self.assertFalse(SurveyAnswer.objects.exists() or Notification.objects.exists())


class ResultTests(SurveyTestCase):
    def results(self, survey, user, group=''):
        return self.staff(survey, user, f'results/?group={group}')

    def test_named_results(self):
        survey = self.send()
        self.answer(survey, self.student)
        self.answer(survey, self.advanced, {'food': picked(other='Sometimes')})
        results = self.results(survey, self.curator)
        self.assertEqual(results['summary']['food'], {'answered': 2, 'options': {'yes': 1, 'no': 0}, 'other': 1})
        self.assertEqual(results['summary']['taste'], {'answered': 1, 'ratings': [0, 0, 0, 0, 1]})
        self.assertEqual([row['name'] for row in results['rows']], ['Advanced', 'Student'])

    def test_anonymous_results_open_after_the_end_and_with_enough_answers(self):
        survey = self.send(is_anonymous=True)
        people = [self.student, *self.make_students(4)]
        for user in people[:4]:
            self.answer(survey, user)
        self.assertEqual(self.results(survey, self.curator), {'locked': 'open', 'count': 4})
        self.end(survey)
        self.assertEqual(self.results(survey, self.curator), {'locked': 'few', 'count': 4})
        Survey.objects.filter(id=survey.id).update(closes_on=TODAY)
        self.answer(survey, people[4])
        self.end(survey)
        results = self.results(survey, self.curator)
        self.assertEqual((results['locked'], results['count']), ('', 5))
        self.assertEqual({tuple(row) for row in results['rows']}, {('answers',)})

    def test_small_groups_cannot_be_worked_out(self):
        counts = {'I40D': 9, 'K26A': 6, 'M10B': 1}
        anonymous, named = Survey(is_anonymous=True), Survey(is_anonymous=False)
        # Nine and six taken from sixteen would leave the one.
        self.assertEqual(surveys._get_groups_to_compare(anonymous, counts), ['I40D'])
        self.assertEqual(surveys._get_groups_to_compare(anonymous, {**counts, 'M10B': 5}), ['I40D', 'K26A', 'M10B'])
        self.assertEqual(surveys._get_groups_to_compare(named, counts), ['I40D', 'K26A', 'M10B'])

    def test_results_of_one_group(self):
        survey = self.ask_university(is_anonymous=True)
        for user in [*self.make_students(5), *self.make_students(4, 'M10B')]:
            self.answer(survey, user)
        self.answer(survey, self.other_group, {'food': picked('no'), 'why': 'Far'})
        self.end(survey)
        self.assertEqual(self.results(survey, self.admin)['groups'], ['I40D', 'M10B'])
        self.assertEqual(self.results(survey, self.admin, 'M10B')['summary']['food']['options'], {'yes': 4, 'no': 1})
        self.staff(survey, self.admin, 'results/?group=K26A', expect=404)

    def test_groups_side_by_side(self):
        questions = [
            {'id': 'taste', 'type': 'rating', 'text': 'Taste?', 'required': False, 'low': '', 'high': ''},
            {'id': 'why', 'type': 'text', 'text': 'Why?', 'required': False},
        ]
        survey = self.ask_university(is_anonymous=True, questions=questions)
        first, second = self.make_students(5), self.make_students(6, 'M10B')
        for user, rating in [*zip(first, (5, 5, 4, 4, 5)), *zip(second, (1, 2, 3, 2, 2))]:
            self.answer(survey, user, {'taste': rating})
        self.answer(survey, second[5], {'why': 'Far'})
        self.end(survey)
        self.assertEqual(self.results(survey, self.admin)['averages'], {
            'taste': [{'group': 'M10B', 'average': 2, 'count': 5}, {'group': 'I40D', 'average': 4.6, 'count': 5}],
        })
        self.assertEqual(self.results(survey, self.admin, 'I40D')['averages'], {})
        rows = list(survey.answers.all())
        self.assertEqual(surveys.compare_groups(questions, rows[:8], ['I40D', 'M10B'], 5)['taste'][0]['group'], 'I40D')

    def test_students_get_numbers_only_and_only_if_they_answered(self):
        survey = self.send()
        for user in (self.student, *self.make_students(4)):
            self.answer(survey, user, {'food': picked(other='My own words')})
        page = self.call('GET', f'surveys/{survey.id}/', self.student)['survey']
        self.assertNotIn('results', page)
        self.end(survey)
        page = self.call('GET', f'surveys/{survey.id}/', self.student)['survey']
        self.assertEqual(page['results']['summary']['food']['other'], 5)
        self.assertNotIn('My own words', str(page))
        self.call('GET', f'surveys/{survey.id}/', self.advanced, expect=409)
        Survey.objects.filter(id=survey.id).update(show_results=False)
        self.assertIsNone(self.call('GET', f'surveys/{survey.id}/', self.student)['survey']['results'])

    def test_who_sees_what(self):
        """Results are for the author; a super admin may look after a curator's survey but not read it."""
        survey, university = self.send(), self.ask_university()
        self.answer(survey, self.student)
        self.assertFalse(self.staff(survey, self.admin)['survey']['is_own'])
        self.staff(survey, self.admin, 'results/', expect=403)
        self.staff(university, self.curator, 'results/', expect=403)
        for path in ('', 'results/', 'people/?group=I40D'):
            self.staff(survey, self.student, path, expect=404)
        second_admin = self.make_user('vice@example.com', role=AEMUser.Roles.ADMIN, is_super_admin=True)
        self.results(university, second_admin)


class CuratorTests(SurveyTestCase):
    def test_curator_sees_who_has_not_answered_the_university(self):
        survey = self.ask_university()
        self.answer(survey, self.student)
        self.answer(survey, self.other_group)
        lists = self.call('GET', 'surveys/staff/?role=curator', self.curator)
        self.assertEqual(lists['own'], [])
        group = {'group': 'I40D', 'answered': 1, 'asked': 2, 'is_reminded': False}
        self.assertEqual(lists['other'][0]['groups'], [group])
        self.assertEqual(self.staff(survey, self.curator)['survey']['groups'], [group])
        people = self.staff(survey, self.curator, 'people/?group=I40D')['people']
        self.assertEqual([(item['name'], item['has_answered']) for item in people], [('Advanced', False), ('Student', True)])
        self.staff(survey, self.curator, 'people/?group=M10B', expect=403)
        self.staff(survey, self.curator, method='PUT', data=self.data(), expect=403)
        self.staff(survey, self.curator, 'close/', 'POST', expect=403)

    def test_curator_reminds_once_a_day(self):
        survey = self.ask_university()
        self.answer(survey, self.student)
        self.assertEqual(self.staff(survey, self.curator, 'remind/', 'POST', {'group': 'I40D'}), {'count': 1})
        self.refuse('reminded_today', 'POST', f'surveys/staff/{survey.id}/remind/', self.curator, {'group': 'I40D'}, 409)
        self.staff(survey, self.curator, 'remind/', 'POST', {'group': 'M10B'}, expect=403)
        # The reminder takes the place of the first notice.
        notice = Notification.objects.get(user=self.advanced)
        self.assertEqual(notice.title, 'Ждём ваш ответ: Canteen')
        self.assertEqual(Notification.objects.filter(user=self.other_group).get().title, 'New survey: Canteen')
        # The author still reaches the groups nobody has reminded.
        self.assertEqual(self.staff(survey, self.admin, 'remind/', 'POST'), {'count': 1})

    def test_lists_of_a_super_admin(self):
        own, others = self.ask_university(), self.send()
        self.send(publish=False)
        lists = self.call('GET', 'surveys/staff/?role=admin', self.admin)
        self.assertEqual([item['id'] for item in lists['own']], [own.id])
        self.assertEqual([item['id'] for item in lists['other']], [others.id])
        self.assertEqual(lists['member_counts'], {'I40D': 2, 'M10B': 1})
        self.call('GET', 'surveys/staff/?role=admin', self.curator, expect=403)
        self.call('DELETE', f'surveys/staff/{others.id}/', self.admin, expect=204)
        self.assertEqual(AdminAuditLog.objects.order_by('id').last().action, 'survey_deleted')


class DailyTests(SurveyTestCase):
    def publish_earlier(self, survey, closes_on):
        Survey.objects.filter(id=survey.id).update(published_at=timezone.now() - timedelta(days=3), closes_on=closes_on)

    @override_settings(AEM_EMAIL_ENABLED=True)
    def test_reminds_on_the_last_two_days(self):
        soon, last, later, new = (self.send(title=title) for title in ('Soon', 'Last', 'Later', 'New'))
        self.publish_earlier(soon, TODAY + timedelta(days=1))
        self.publish_earlier(last, TODAY)
        self.publish_earlier(later, TODAY + timedelta(days=2))
        Survey.objects.filter(id=new.id).update(closes_on=TODAY)
        self.answer(last, self.student)
        self.assertEqual(surveys.run_daily(), {'closed': 0, 'reminded': 3})
        self.assertEqual(surveys.run_daily(), {'closed': 0, 'reminded': 0})
        self.assertEqual(
            set(Notification.objects.filter(user=self.advanced).values_list('title', flat=True)),
            {'Ждём ваш ответ: Soon', 'Последний день опроса: Last', 'Новый опрос: Later', 'Новый опрос: New'},
        )
        self.assertCountEqual([address for message in mail.outbox for address in message.bcc],
                              ['student@example.com', 'advanced@example.com', 'advanced@example.com'])
        self.assertIn(f'https://www.eventajou.uz/surveys/{soon.id}', mail.outbox[0].body)

    @override_settings(AEM_EMAIL_ENABLED=True)
    def test_big_surveys_do_not_use_up_the_mailbox(self):
        survey = self.send()
        with patch('accounts.surveys.MAX_REMINDER_EMAILS', 1):
            self.assertEqual(surveys.remind(survey), 2)
        self.assertEqual(mail.outbox, [])

    def test_the_author_hears_that_it_is_over(self):
        survey = self.send()
        self.answer(survey, self.student)
        self.publish_earlier(survey, TODAY - timedelta(days=1))
        self.assertEqual(surveys.run_daily(), {'closed': 1, 'reminded': 0})
        self.assertEqual(surveys.run_daily(), {'closed': 0, 'reminded': 0})
        notice = Notification.objects.get(user=self.curator)
        self.assertEqual(notice.link_url, '/cabinet?as=curator&tab=surveys')
        self.assertIn('Answers: 1.', notice.message)
        self.assertFalse(Notification.objects.filter(user=self.advanced).exists())

    def test_job_needs_the_secret(self):
        self.assertEqual(self.client.get('/api/cron/surveys/').status_code, 401)
        with override_settings(CRON_SECRET='secret'):
            response = self.client.get('/api/cron/surveys/', headers={'Authorization': 'Bearer secret'})
        self.assertEqual(response.json(), {'closed': 0, 'reminded': 0})


class QueryTests(SurveyTestCase):
    def test_lists_do_not_ask_the_database_per_survey(self):
        def count(path, user):
            with CaptureQueriesContext(connection) as context:
                self.call('GET', path, user)
            return len(context)

        pages = (('surveys/', self.student), ('surveys/staff/?role=curator', self.curator), ('surveys/staff/?role=admin', self.admin))
        self.ask_university()
        self.send()
        before = [count(*page) for page in pages]
        for _ in range(4):
            self.ask_university()
            self.send()
        self.assertEqual([count(*page) for page in pages], before)
