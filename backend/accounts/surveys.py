"""Surveys: who asks whom, who has answered, and who may see the answers.

Super admins ask the whole university or chosen groups, curators their own
groups, professors the groups they teach. In a named survey the author sees
who said what. In an anonymous one the answers are kept without the person,
and the results open only after it closes and has enough answers, so nobody
can watch the numbers change as one person answers.
"""
import re
from collections import defaultdict
from datetime import timedelta
from math import ceil

from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone

from . import cabinet
from .auth_emails import SITE_URL
from .cabinet import CabinetError
from .cabinet_texts import format_day, format_questions, get_text
from .models import (
    AEMUser,
    Notification,
    Survey,
    SurveyAnswer,
    SurveyAudience,
    SurveyParticipant,
    SurveyReminder,
)

Roles = Survey.Roles

MAX_QUESTIONS = 40
MAX_OPTIONS = 25
MAX_DAYS = 120
# With fewer answers than this, numbers can point to a person.
MIN_ANSWERS = 5
STUDENT_DAYS = 240
# The mailbox that sends sign-up codes has a daily limit, so only surveys for
# a few groups are sent there too.
MAX_REMINDER_EMAILS = 100

_ID = re.compile(r'[A-Za-z0-9_-]{1,24}')
# Seconds a question takes, for "about 2 minutes".
_SECONDS = {'choice': 9, 'rating': 6, 'text': 30}


# --- Questions and answers ---------------------------------------------------

def _clean_id(value, taken):
    value = str(value or '')
    if not _ID.fullmatch(value) or value in taken:
        raise CabinetError('invalid', 'Every question and option needs its own id.')
    taken.add(value)
    return value


def _clean_options(item, is_draft):
    options, taken = item.get('options') or [], set()
    if not isinstance(options, list) or not all(isinstance(option, dict) for option in options):
        raise CabinetError('invalid', 'options must be a list.')
    if len(options) > MAX_OPTIONS:
        raise CabinetError('too_many_options', f'Add at most {MAX_OPTIONS} options.')
    result = [
        {'id': _clean_id(option.get('id'), taken), 'text': cabinet.clean_text(option, 'text', 200)}
        for option in options
    ]
    if not is_draft and (len(result) + bool(item.get('other')) < 2 or not all(option['text'] for option in result)):
        raise CabinetError('options_required', 'A question with choices needs at least two of them.')
    return result


def clean_questions(items, *, is_draft):
    """A draft may still have empty places; its shape is checked all the same."""
    if not isinstance(items, list) or not all(isinstance(item, dict) for item in items):
        raise CabinetError('invalid', 'questions must be a list.')
    if len(items) > MAX_QUESTIONS:
        raise CabinetError('too_many_questions', f'Add at most {MAX_QUESTIONS} questions.')
    if not items and not is_draft:
        raise CabinetError('questions_required', 'Add a question.')

    questions, taken, choices = [], set(), {}
    for item in items:
        kind = item.get('type')
        if kind not in _SECONDS:
            raise CabinetError('invalid', 'Unknown type of question.')
        question = {
            'id': _clean_id(item.get('id'), taken),
            'type': kind,
            'text': cabinet.clean_text(item, 'text', 500),
            'required': bool(item.get('required')),
        }
        if not question['text'] and not is_draft:
            raise CabinetError('question_text_required', 'Write every question.')
        if kind == 'choice':
            question['multiple'] = bool(item.get('multiple'))
            question['other'] = bool(item.get('other'))
            question['options'] = _clean_options(item, is_draft)
        elif kind == 'rating':
            question['low'] = cabinet.clean_text(item, 'low', 60)
            question['high'] = cabinet.clean_text(item, 'high', 60)

        # Only for those who picked an option of an earlier question.
        condition = item.get('show_if')
        if condition:
            source, option = (condition.get('question'), condition.get('option')) if isinstance(condition, dict) else ('', '')
            if option in choices.get(source, ()):
                question['show_if'] = {'question': source, 'option': option}
            elif not is_draft:
                raise CabinetError('condition', 'A condition must point to an earlier question.')
        if kind == 'choice':
            choices[question['id']] = {option['id'] for option in question['options']}
        questions.append(question)
    return questions


def _clean_answer(question, value):
    """The answer in the form it is stored, or None when there is none."""
    kind = question['type']
    if value is None:
        return None
    if kind == 'rating':
        if not isinstance(value, int) or not 1 <= value <= 5:
            raise CabinetError('invalid', 'A rating is a number from 1 to 5.')
        return value
    if kind == 'text':
        return cabinet.clean_text({'answer': value}, 'answer', 3000) or None

    if not isinstance(value, dict) or not isinstance(value.get('picked') or [], list):
        raise CabinetError('invalid', 'Picked options are expected.')
    chosen = value.get('picked') or []
    picked = [option['id'] for option in question['options'] if option['id'] in chosen]
    other = cabinet.clean_text(value, 'other', 500) if question['other'] else ''
    if len(picked) != len(chosen):
        # The author corrected the questions while this person was answering.
        raise CabinetError('questions_changed', 'The questions have changed.', 409)
    if not question['multiple'] and len(picked) + bool(other) > 1:
        raise CabinetError('invalid', 'Pick one option.')
    return {'picked': picked, 'other': other} if picked or other else None


def clean_answers(questions, raw):
    """Answers to the questions this person was shown, and nothing else."""
    if not isinstance(raw, dict):
        raise CabinetError('invalid', 'answers must be an object.')
    if not raw.keys() <= {question['id'] for question in questions}:
        raise CabinetError('questions_changed', 'The questions have changed.', 409)
    answers = {}
    for question in questions:
        condition = question.get('show_if')
        if condition and condition['option'] not in (answers.get(condition['question']) or {}).get('picked', ()):
            continue
        answer = _clean_answer(question, raw.get(question['id']))
        if answer is not None:
            answers[question['id']] = answer
        elif question['required']:
            raise CabinetError('answer_required', 'Answer every required question.')
    if not answers:
        raise CabinetError('answer_required', 'Answer at least one question.')
    return answers


def get_minutes(questions):
    return max(1, ceil(sum(_SECONDS[question['type']] for question in questions) / 60))


def summarize(questions, answers):
    """How often each option was picked. `answers`: what `clean_answers` gave, one per person."""
    summary = {}
    for question in questions:
        given = [item[question['id']] for item in answers if question['id'] in item]
        result = {'answered': len(given)}
        if question['type'] == 'choice':
            result['options'] = {
                option['id']: sum(option['id'] in answer['picked'] for answer in given) for option in question['options']
            }
            result['other'] = sum(bool(answer['other']) for answer in given)
        elif question['type'] == 'rating':
            result['ratings'] = [given.count(value) for value in range(1, 6)]
        summary[question['id']] = result
    return summary


def compare_groups(questions, rows, groups, least=1):
    """{rating question: the average of each group with at least `least` answers, the lowest first}."""
    result = {}
    for question in questions:
        if question['type'] != 'rating':
            continue
        given = defaultdict(list)
        for row in rows:
            if row.group_name in groups and question['id'] in row.answers:
                given[row.group_name].append(row.answers[question['id']])
        averages = [
            {'group': name, 'average': round(sum(values) / len(values), 2), 'count': len(values)}
            for name, values in given.items()
            if len(values) >= least
        ]
        result[question['id']] = sorted(averages, key=lambda item: (item['average'], item['group']))
    return result


# --- Who is asked ------------------------------------------------------------

def _students(survey=None, groups=None):
    """Students are the people who chose a study group."""
    people = AEMUser.objects.filter(is_active=True, study_group__isnull=False).exclude(study_group='')
    if groups is None and survey is not None and not survey.is_for_all:
        groups = [item.group_name for item in survey.audience.all()]
    if groups is not None:
        people = people.filter(study_group__in=groups)
    if survey is not None:
        people = people.exclude(id=survey.author_id)
    return people


def is_asked(survey, user):
    if not user.study_group or survey.author_id == user.id:
        return False
    return survey.is_for_all or any(item.includes(user) for item in survey.audience.all())


def get_waiting(survey, groups=None):
    """The students who still have to answer."""
    people = _students(survey, groups).exclude(id__in=survey.participants.values('user_id'))
    return [user for user in people.select_related('settings').order_by('full_name', 'id') if is_asked(survey, user)]


def get_progress(surveys, groups=None):
    """{survey id: {group: [answered, asked]}}, in three queries for any number of surveys."""
    if not surveys:
        return {}
    names = groups
    if names is None and not any(survey.is_for_all for survey in surveys):
        names = {item.group_name for survey in surveys for item in survey.audience.all()}
    people = list(_students(groups=names))
    given = SurveyParticipant.objects.filter(survey__in=surveys)
    if names is not None:
        given = given.filter(Q(group_name__in=names) | Q(user__study_group__in=names))
    answered = defaultdict(dict)
    for survey_id, user_id, group_name in given.values_list('survey_id', 'user_id', 'group_name'):
        answered[survey_id][user_id] = group_name

    progress = {}
    for survey in surveys:
        counts = defaultdict(lambda: [0, 0])
        for group_name in answered[survey.id].values():
            if names is None or group_name in names:
                counts[group_name][0] += 1
                counts[group_name][1] += 1
        for user in people:
            if user.id not in answered[survey.id] and is_asked(survey, user):
                counts[user.study_group][1] += 1
        progress[survey.id] = dict(sorted(counts.items()))
    return progress


# --- Making and changing a survey --------------------------------------------

def require_role(user, role):
    if role == Roles.ADMIN:
        allowed = user.has_full_admin_access
    elif role == Roles.CURATOR:
        allowed = user.curated_groups.exists()
    else:
        allowed = role == Roles.TEACHER and user.is_teacher
    if not allowed:
        raise CabinetError('not_allowed', 'You cannot send surveys.', 403)


def can_manage(survey, user):
    """Surveys of the university belong to all super admins, the others to their author."""
    if survey.role == Roles.ADMIN:
        return user.has_full_admin_access
    return survey.author_id == user.id


def _clean_audience(user, role, data, *, is_draft):
    chosen = data.get('audience') or []
    if not isinstance(chosen, list) or not all(isinstance(item, dict) for item in chosen):
        raise CabinetError('invalid', 'audience must be a list.')
    keys = {(str(item.get('name') or ''), str(item.get('part') or '')) for item in chosen}
    if not keys:
        if is_draft:
            return []
        raise CabinetError('groups_required', 'Choose at least one group.')

    if role == Roles.CURATOR:
        own = {(name, ''): cabinet.Audience(name, '', []) for name in cabinet.get_curator_groups(user)}
    elif role == Roles.TEACHER:
        teaching = cabinet.get_teaching(user.teacher_name, cabinet.load_timetables())
        own = {key: item for groups in teaching.values() for key, item in groups.items()}
    else:
        own = {
            (group['name'], ''): cabinet.Audience(group['name'], '', [])
            for timetable in cabinet.load_timetables()
            for group in timetable['groups']
        }
    if not keys <= own.keys():
        raise CabinetError('not_your_group', 'You can ask only your own groups.', 403)
    return [own[key] for key in sorted(keys)]


def _clean_closing_day(data):
    today = timezone.localdate()
    day = cabinet.clean_date(data.get('closes_on'), 'closing_required')
    if not today <= day <= today + timedelta(days=MAX_DAYS):
        raise CabinetError('closing_passed', 'Choose a day in the next four months.')
    return day


def save_survey(user, data, survey=None):
    """Creates a survey or changes one. A draft can change in every way; after it
    is sent, only what does not change what people were asked."""
    is_new = survey is None
    role = data.get('role') if is_new else survey.role
    require_role(user, role)
    if is_new:
        survey = Survey(author=user, role=role)
    news = ''
    with transaction.atomic():
        if not is_new:
            # Nobody can answer while the questions are being changed.
            survey = Survey.objects.select_for_update().select_related('author').get(id=survey.id)
        if survey.state == 'draft':
            news = _save_draft(user, data, survey)
        elif survey.state == 'open':
            _change_open(data, survey)
        else:
            news = _change_closed(data, survey)
    if news:
        _tell(survey, news)
    return get_survey(survey.id)


def _save_draft(user, data, survey):
    is_draft = not data.get('publish')
    survey.title = cabinet.clean_text(data, 'title', 200, required=not is_draft)
    survey.description = cabinet.clean_text(data, 'description', 2000)
    survey.questions = clean_questions(data.get('questions') or [], is_draft=is_draft)
    survey.is_anonymous = bool(data.get('is_anonymous'))
    survey.is_for_all = survey.role == Roles.ADMIN and bool(data.get('is_for_all'))
    survey.show_results = bool(data.get('show_results', True))
    audience = [] if survey.is_for_all else _clean_audience(user, survey.role, data, is_draft=is_draft)
    if is_draft:
        survey.closes_on = cabinet.clean_date(data['closes_on']) if data.get('closes_on') else None
    else:
        survey.closes_on = _clean_closing_day(data)
        survey.published_at = timezone.now()
        # Whoever sends it signs it: another super admin may have started the draft.
        survey.author = user
    survey.updated_at = timezone.now()
    survey.save()
    survey.audience.all().delete()
    SurveyAudience.objects.bulk_create(
        SurveyAudience(survey=survey, group_name=item.group, part=item.part, other_parts=item.other_parts)
        for item in audience
    )
    return '' if is_draft else 'survey_new'


def _change_open(data, survey):
    survey.title = cabinet.clean_text(data, 'title', 200, required=True)
    survey.description = cabinet.clean_text(data, 'description', 2000)
    survey.show_results = bool(data.get('show_results', survey.show_results))
    if str(data.get('closes_on')) != survey.closes_on.isoformat():
        survey.closes_on = _clean_closing_day(data)
    if 'questions' in data:
        questions = clean_questions(data['questions'], is_draft=False)
        if questions != survey.questions:
            if survey.participants.exists():
                raise CabinetError('already_answered_by_some', 'Somebody has already answered these questions.', 409)
            survey.questions = questions
    survey.updated_at = timezone.now()
    survey.save()


def _change_closed(data, survey):
    news = ''
    # A last day for a survey that is over opens it again, even the same day as before.
    if data.get('closes_on'):
        if not _can_reopen(survey):
            raise CabinetError('cannot_reopen', 'An anonymous survey cannot be opened again.', 409)
        survey.closes_on, survey.closed_at = _clean_closing_day(data), None
    if 'show_results' in data:
        survey.show_results = bool(data['show_results'])
    if 'conclusion' in data:
        conclusion = cabinet.clean_text(data, 'conclusion', 2000)
        if conclusion and not survey.conclusion:
            news = 'survey_conclusion'
        survey.conclusion = conclusion
    survey.updated_at = timezone.now()
    survey.save()
    return news


def _can_reopen(survey):
    """Once anonymous results have been open, one more answer would show up in them."""
    return not survey.is_anonymous or survey.participants.count() < MIN_ANSWERS


def close_survey(survey):
    if survey.state != 'open':
        raise CabinetError('survey_closed', 'The survey is not open.', 409)
    survey.closed_at = survey.updated_at = timezone.now()
    survey.closes_on = min(survey.closes_on, timezone.localdate())
    survey.save(update_fields=['closes_on', 'closed_at', 'updated_at'])
    _notices(survey).filter(read_at__isnull=True).delete()


def delete_survey(survey):
    notices = _notices(survey)
    survey.delete()
    notices.delete()


# --- Answering ---------------------------------------------------------------

def submit(user, survey_id, raw):
    with transaction.atomic():
        survey = Survey.objects.select_for_update().filter(id=survey_id).first()
        if survey is None or survey.state == 'draft':
            raise CabinetError('survey_not_found', 'This survey does not exist.', 404)
        if not is_asked(survey, user):
            raise CabinetError('not_for_you', 'This survey is for other groups.', 403)
        if survey.state != 'open':
            raise CabinetError('survey_closed', 'The survey is closed.', 409)
        answers = clean_answers(survey.questions, raw)
        try:
            with transaction.atomic():
                SurveyParticipant.objects.create(
                    survey=survey, user=user, group_name=user.study_group, answered_on=timezone.localdate(),
                )
        except IntegrityError as exc:
            raise CabinetError('already_answered', 'You have already answered.', 409) from exc
        SurveyAnswer.objects.create(
            survey=survey,
            user=None if survey.is_anonymous else user,
            group_name=user.study_group,
            answers=answers,
        )
    now = timezone.now()
    _notices(survey).filter(user=user, read_at__isnull=True).update(read_at=now, updated_at=now)


# --- Results -----------------------------------------------------------------

def _get_groups_to_compare(survey, counts):
    """Groups whose own results may be shown. In an anonymous survey a small
    group stays hidden, also from anyone who subtracts the others from the total."""
    if not survey.is_anonymous:
        return sorted(counts)
    shown = {name: count for name, count in counts.items() if count >= MIN_ANSWERS}
    hidden = sum(counts.values()) - sum(shown.values())
    while shown and 0 < hidden < MIN_ANSWERS:
        smallest = min(shown, key=shown.get)
        hidden += shown.pop(smallest)
    return sorted(shown)


def get_results(survey, group=''):
    """For the author. `locked` says why the results are not open yet."""
    counts = dict(survey.answers.values_list('group_name').annotate(Count('id')))
    count = sum(counts.values())
    if survey.is_anonymous and survey.state == 'open':
        return {'locked': 'open', 'count': count}
    if survey.is_anonymous and count < MIN_ANSWERS:
        return {'locked': 'few', 'count': count}
    groups = _get_groups_to_compare(survey, counts)
    # A random order, so an anonymous list says nothing about who was first.
    answers = survey.answers.select_related('user').order_by('id')
    if group:
        if group not in groups:
            raise CabinetError('group_not_found', 'This group has no results of its own.', 404)
        answers = answers.filter(group_name=group)
    rows = list(answers)
    if not survey.is_anonymous:
        rows.sort(key=lambda row: (row.group_name, row.user.full_name))
    return {
        'locked': '',
        'count': len(rows),
        'groups': groups if len(groups) > 1 else [],
        'summary': summarize(survey.questions, [row.answers for row in rows]),
        'averages': {} if group or len(groups) < 2 else compare_groups(
            survey.questions, rows, groups, MIN_ANSWERS if survey.is_anonymous else 1,
        ),
        'rows': [
            {'answers': row.answers}
            if survey.is_anonymous
            else {'name': row.user.full_name, 'email': row.user.email, 'group': row.group_name, 'answers': row.answers}
            for row in rows
        ],
    }


def get_shared_results(survey):
    """Numbers for the people who answered. Never anyone's own words."""
    if survey.state != 'closed' or not survey.show_results:
        return None
    answers = list(survey.answers.values_list('answers', flat=True))
    if len(answers) < MIN_ANSWERS:
        return None
    return {'count': len(answers), 'summary': summarize(survey.questions, answers)}


# --- Reading -----------------------------------------------------------------

def _load(queryset):
    return queryset.select_related('author').prefetch_related('audience')


def get_survey(survey_id):
    return _load(Survey.objects.filter(id=survey_id)).first()


def get_author_name(survey):
    return (survey.role == Roles.TEACHER and survey.author.teacher_name) or survey.author.full_name


def serialize(survey):
    return {
        'id': survey.id,
        'role': survey.role,
        'author': get_author_name(survey),
        'title': survey.title,
        'description': survey.description,
        'is_anonymous': survey.is_anonymous,
        'closes_on': survey.closes_on,
        'state': survey.state,
        'question_count': len(survey.questions),
        'minutes': get_minutes(survey.questions),
        'conclusion': survey.conclusion,
    }


def _count_group(progress, survey, group_name):
    answered, asked = progress.get(survey.id, {}).get(group_name, (0, 0))
    return {'group': group_name, 'answered': answered, 'asked': asked}


def get_student_surveys(user):
    """What waits for this student's answer, and what they have answered."""
    answered = dict(SurveyParticipant.objects.filter(user=user).values_list('survey_id', 'group_name'))
    if not user.study_group and not answered:
        return []
    since = timezone.now() - timedelta(days=STUDENT_DAYS)
    asked = Q(id__in=answered) | Q(is_for_all=True) | Q(
        id__in=SurveyAudience.objects.filter(group_name=user.study_group or '').values('survey_id'),
    )
    surveys = [
        survey
        for survey in _load(Survey.objects.filter(asked, published_at__gte=since)).order_by('closes_on', 'id')
        if survey.id in answered or (survey.state == 'open' and is_asked(survey, user))
    ]
    open_ones = [survey for survey in surveys if survey.state == 'open']
    names = {answered.get(survey.id, user.study_group) for survey in open_ones}
    progress = get_progress(open_ones, names) if names else {}
    result = []
    for survey in surveys:
        item = {**serialize(survey), 'is_answered': survey.id in answered}
        if survey.state == 'open':
            item['group_progress'] = _count_group(progress, survey, answered.get(survey.id, user.study_group))
        else:
            item['has_results'] = survey.show_results
        result.append(item)
    return result


def get_for_student(user, survey_id):
    survey = get_survey(survey_id)
    if survey is None or survey.state == 'draft':
        raise CabinetError('survey_not_found', 'This survey does not exist.', 404)
    mine = survey.participants.filter(user=user).first()
    if mine is None:
        if not user.study_group:
            raise CabinetError('group_needed', 'Choose your group first.', 403)
        if not is_asked(survey, user):
            raise CabinetError('not_for_you', 'This survey is for other groups.', 403)
        if survey.state != 'open':
            raise CabinetError('survey_closed', 'The survey is closed.', 409)
    item = {**serialize(survey), 'is_answered': mine is not None, 'questions': survey.questions}
    item['has_results'] = survey.show_results
    if survey.state == 'open':
        name = mine.group_name if mine else user.study_group
        item['group_progress'] = _count_group(get_progress([survey], {name}), survey, name)
    else:
        item['results'] = get_shared_results(survey)
    return item


def _serialize_for_staff(survey, counts, progress):
    groups = progress.get(survey.id, {})
    return {
        **serialize(survey),
        'is_for_all': survey.is_for_all,
        'show_results': survey.show_results,
        'audience': [{'name': item.group_name, 'part': item.part} for item in survey.audience.all()],
        'published_at': survey.published_at,
        'updated_at': survey.updated_at,
        'answer_count': counts.get(survey.id, 0),
        'answered': sum(item[0] for item in groups.values()),
        'asked': sum(item[1] for item in groups.values()),
    }


def _serialize_list(surveys):
    counts = dict(
        SurveyParticipant.objects.filter(survey__in=surveys).values_list('survey_id').annotate(Count('id')),
    )
    progress = get_progress([survey for survey in surveys if survey.state == 'open'])
    return [_serialize_for_staff(survey, counts, progress) for survey in surveys]


def get_staff_surveys(user, role):
    """`own`: surveys this person looks after. `other`: for a curator, what the
    university asks their groups; for a super admin, what curators and professors ask."""
    require_role(user, role)
    published = Survey.objects.filter(published_at__isnull=False)
    if role == Roles.ADMIN:
        own = Survey.objects.filter(role=role)
        other = published.exclude(role=role)
    else:
        own = Survey.objects.filter(role=role, author=user)
        other = published.none()
    own = list(_load(own).order_by('-updated_at')[:200])
    result = {'own': _serialize_list(own), 'other': []}
    if role == Roles.ADMIN:
        # The cabinets already know how many students their groups have.
        result['member_counts'] = dict(_students().values_list('study_group').annotate(Count('id')))
    if role != Roles.CURATOR:
        result['other'] = _serialize_list(list(_load(other).order_by('-published_at')[:200]))
        return result

    groups = cabinet.get_curator_groups(user)
    received = list(_load(_get_open(_asks_as_university(groups))))
    progress = get_progress(received, set(groups))
    reminded = _get_reminded(received)
    result['other'] = [
        {**serialize(survey), 'groups': _list_groups(survey, progress, reminded)} for survey in received
    ]
    return result


def _asks_as_university(groups):
    asked = SurveyAudience.objects.filter(group_name__in=groups).values('survey_id')
    return Q(role=Roles.ADMIN) & (Q(is_for_all=True) | Q(id__in=asked))


def _get_open(condition):
    return Survey.objects.filter(
        condition, published_at__isnull=False, closed_at__isnull=True, closes_on__gte=timezone.localdate(),
    ).order_by('closes_on', 'id')


def get_open_for_tutor(user, groups):
    """Open surveys that students of these groups have not answered yet."""
    found = list(_load(_get_open(Q(role=Roles.CURATOR, author=user) | _asks_as_university(groups))))
    progress = get_progress(found, set(groups))
    rows = []
    for survey in found:
        waiting = sum(asked - answered for answered, asked in progress.get(survey.id, {}).values())
        if waiting:
            rows.append({'id': survey.id, 'title': survey.title, 'closes_on': survey.closes_on, 'waiting': waiting})
    return rows


def _get_reminded(surveys):
    rows = SurveyReminder.objects.filter(survey__in=surveys, sent_on=timezone.localdate())
    return set(rows.values_list('survey_id', 'group_name'))


def _list_groups(survey, progress, reminded):
    return [
        {'group': name, 'answered': answered, 'asked': asked, 'is_reminded': (survey.id, name) in reminded}
        for name, (answered, asked) in progress.get(survey.id, {}).items()
    ]


def get_for_staff(user, survey_id):
    """(survey, groups this person may look at or None for all, whether it is theirs)."""
    survey = get_survey(survey_id)
    if survey is not None:
        if can_manage(survey, user):
            return survey, None, True
        if survey.state != 'draft':
            if user.has_full_admin_access:
                return survey, None, False
            if survey.role == Roles.ADMIN:
                own = set(cabinet.get_curator_groups(user))
                if not survey.is_for_all:
                    own &= {item.group_name for item in survey.audience.all()}
                if own:
                    return survey, own, False
    raise CabinetError('survey_not_found', 'This survey does not exist.', 404)


def serialize_detail(survey, groups, is_own):
    progress = {} if survey.state == 'draft' else get_progress([survey], groups)
    answers = survey.participants.count() if groups is None else 0
    return {
        **_serialize_for_staff(survey, {survey.id: answers}, progress),
        'questions': survey.questions,
        'is_own': is_own,
        'can_reopen': is_own and survey.state == 'closed' and _can_reopen(survey),
        'groups': _list_groups(survey, progress, _get_reminded([survey])),
    }


def get_people(survey, group_name):
    """Who of the group has answered and who has not. Never what they said."""
    done = survey.participants.filter(group_name=group_name).select_related('user')
    people = [{'id': item.user_id, 'name': item.user.full_name, 'has_answered': True} for item in done]
    people += [{'id': user.id, 'name': user.full_name, 'has_answered': False} for user in get_waiting(survey, [group_name])]
    return sorted(people, key=lambda person: (person['has_answered'], person['name']))


# --- Telling people ----------------------------------------------------------

def _link(survey):
    return f'/surveys/{survey.id}'


def _notices(survey):
    return Notification.objects.filter(notification_type=Notification.Types.CABINET, link_url=_link(survey))


def _get_texts(survey, kind, users, **values):
    texts = {}
    for language in {cabinet.get_language(user) for user in users}:
        texts[language] = get_text(
            kind,
            language,
            title=survey.title,
            author=get_author_name(survey),
            questions=format_questions(len(survey.questions), language),
            due=format_day(survey.closes_on, language),
            conclusion=survey.conclusion[:300],
            **values,
        )
    return texts


def _send(survey, kind, users):
    """A newer notice takes the place of an older one nobody has opened."""
    texts = _get_texts(survey, kind, users)
    _notices(survey).filter(user__in=users, read_at__isnull=True).delete()
    cabinet.send_notices([(user, *texts[cabinet.get_language(user)]) for user in users], _link(survey))
    return texts


def _tell(survey, news):
    survey = get_survey(survey.id)
    if news == 'survey_new':
        _send(survey, news, get_waiting(survey))
    else:
        people = AEMUser.objects.filter(is_active=True, id__in=survey.participants.values('user_id'))
        _send(survey, news, list(people.select_related('settings')))


def remind(survey, groups=None):
    """Reminds those who have not answered. Returns how many people that is."""
    today = timezone.localdate()
    waiting = get_waiting(survey, groups)
    names = {user.study_group for user in waiting}
    names -= set(survey.reminders.filter(sent_on=today, group_name__in=names).values_list('group_name', flat=True))
    waiting = [user for user in waiting if user.study_group in names]
    if not waiting:
        return 0
    SurveyReminder.objects.bulk_create(
        [SurveyReminder(survey=survey, group_name=name, sent_on=today) for name in sorted(names)],
        ignore_conflicts=True,
    )
    texts = _send(survey, 'survey_last_day' if survey.closes_on == today else 'survey_reminder', waiting)
    if len(waiting) <= MAX_REMINDER_EMAILS:
        link = f'{SITE_URL}{_link(survey)}'
        cabinet.email_students(waiting, {lang: (title, f'{message}\n\n{link}') for lang, (title, message) in texts.items()})
    return len(waiting)


def run_daily():
    """Once a day: reminds before the last day and on it, and ends what is over."""
    today = timezone.localdate()
    running = _load(Survey.objects.filter(published_at__isnull=False, closed_at__isnull=True)).order_by('id')
    closed = reminded = 0
    for survey in running.filter(closes_on__lt=today):
        now = timezone.now()
        # Only one of two runs at the same time gets to close it.
        if not Survey.objects.filter(id=survey.id, closed_at__isnull=True).update(closed_at=now, updated_at=now):
            continue
        closed += 1
        _notices(survey).filter(read_at__isnull=True).delete()
        cabinet.notify_person(
            survey.author,
            'survey_closed',
            # The admin panel has an address of its own.
            {Roles.CURATOR: '/cabinet?as=curator&tab=surveys', Roles.TEACHER: '/cabinet?tab=surveys'}.get(survey.role, ''),
            title=survey.title,
            count=survey.participants.count(),
        )
    for survey in running.filter(closes_on__range=(today, today + timedelta(days=1))):
        if timezone.localdate(survey.published_at) < today:
            reminded += remind(survey)
    return {'closed': closed, 'reminded': reminded}
