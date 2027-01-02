"""Professors' and curators' cabinets: who may send what to which study group.

A professor writes only to the groups the timetable says they teach; a curator
only to the groups a super admin gave them. Students see the posts of their own
group and of nobody else's.
"""
import logging
import re
from collections import namedtuple
from datetime import date, timedelta

from django.conf import settings
from django.core.mail import EmailMessage
from django.db import transaction
from django.utils import timezone

from . import cabinet_files
from .cabinet_texts import format_day, format_when, get_text
from .models import (
    AEMUser,
    Event,
    GroupCurator,
    GroupPost,
    GroupPostAudience,
    GroupPostFile,
    Notification,
    TaskAnswerFile,
    UserSettings,
)
from .notifications import user_wants_notifications
from .timetable import TimetableUnavailable, get_timetables

logger = logging.getLogger(__name__)

Kinds = GroupPost.Kinds
TEACHER_KINDS = (Kinds.TASK, Kinds.MATERIAL, Kinds.CHANGE)
# Where on the timetable page students find each kind.
STUDENT_TABS = {Kinds.TASK: 'tasks', Kinds.MATERIAL: 'files', Kinds.MESSAGE: 'messages'}

# What students find under "messages", with the number of new ones.
READ_KINDS = (Kinds.MESSAGE, Kinds.CHANGE)

FEED_DAYS = 240
FEED_LIMIT = 300
# Gmail refuses messages to more than 100 addresses.
EMAIL_BATCH = 80
# How far ahead a lesson can be changed.
CHANGE_DAYS = 90
# Once a week every group meets its tutor in this lesson.
TUTOR_LESSON = 'future hour'
MAX_BODY = 5000

Audience = namedtuple('Audience', 'group part other_parts')


class CabinetError(Exception):
    """A refusal. The front end shows its own words for `code`."""

    def __init__(self, code, detail, status_code=400):
        super().__init__(detail)
        self.code = code
        self.status_code = status_code


# --- Reading what was sent ---------------------------------------------------

def clean_text(data, name, limit, *, required=False):
    value = data.get(name) or ''
    if not isinstance(value, str):
        raise CabinetError('invalid', f'{name} must be text.')
    value = value.replace('\r\n', '\n').strip()
    if required and not value:
        raise CabinetError(f'{name}_required', f'{name} is required.')
    if len(value) > limit:
        raise CabinetError('too_long', f'{name} is longer than {limit} characters.')
    return value


def clean_date(value, code='date_required'):
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise CabinetError(code, 'Choose a date.') from None


def _number(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        raise CabinetError('invalid', 'A number is expected.') from None


# --- The timetable -----------------------------------------------------------

def load_timetables():
    try:
        return get_timetables()
    except TimetableUnavailable as exc:
        raise CabinetError('timetable_unavailable', 'The timetable is not available right now.', 503) from exc


def get_timetable_on(timetables, day):
    key = day.isoformat()
    fitting = [item for item in timetables if item['from'] <= key and (not item['to'] or key <= item['to'])]
    return max(fitting, key=lambda item: item['from'], default=None)


def get_group_names(timetables):
    return {group['name'] for timetable in timetables for group in timetable['groups']}


def get_teacher_names(timetables):
    """Professors only. Whoever holds nothing but Future Hour is a tutor and gives no homework."""
    tutors, professors = set(), set()
    for timetable in timetables:
        if not timetable['is_exam']:
            for lesson in timetable['lessons']:
                is_tutor_lesson = ' '.join(lesson['subject'].lower().split()) == TUTOR_LESSON
                (tutors if is_tutor_lesson else professors).update(lesson['teachers'])
    names = {name for timetable in timetables for name in timetable['teachers']}
    return sorted(names - (tutors - professors))


def _other_parts(timetable, group_name, part):
    choices = next((group['parts'] for group in timetable['groups'] if group['name'] == group_name), [])
    return [other for choice in choices if part in choice for other in choice if other != part]


def _lesson_audience(timetable, lesson):
    return [
        Audience(group['name'], group['part'], _other_parts(timetable, group['name'], group['part']))
        for group in lesson['groups']
    ]


def get_teaching(teacher_name, timetables):
    """{subject: {(group, part): Audience}} for everything this professor teaches."""
    teaching = {}
    for timetable in timetables:
        for lesson in timetable['lessons']:
            if teacher_name in lesson['teachers']:
                for item in _lesson_audience(timetable, lesson):
                    teaching.setdefault(lesson['subject'], {})[item.group, item.part] = item
    return teaching


def _period(timetable, number):
    period = next((item for item in timetable['periods'] if item['n'] == number), None)
    if period is None:
        raise CabinetError('time_required', 'Choose a time from the timetable.')
    return period


def _overlaps(item, first, last):
    return item['first'] <= last and item['last'] >= first


# --- Rights ------------------------------------------------------------------

def get_curator_groups(user):
    return sorted(user.curated_groups.values_list('group_name', flat=True))


def require_teacher(user):
    if not user.is_teacher:
        raise CabinetError('teacher_only', 'Only confirmed professors can do this.', 403)


def require_curator(user, group_name):
    if group_name not in get_curator_groups(user):
        raise CabinetError('curator_only', 'You are not the tutor of this group.', 403)


# --- Posts -------------------------------------------------------------------

def _clean_audience(user, data, kind, subject):
    chosen = data.get('audience')
    if not isinstance(chosen, list) or not chosen or not all(isinstance(item, dict) for item in chosen):
        raise CabinetError('groups_required', 'Choose at least one group.')
    keys = {(str(item.get('name') or ''), str(item.get('part') or '')) for item in chosen}

    if kind == Kinds.MESSAGE:
        own = {(name, ''): Audience(name, '', []) for name in get_curator_groups(user)}
    else:
        # Any of the professor's groups: the timetable may not show this subject for
        # a group yet, but it is a group they teach.
        teaching = get_teaching(user.teacher_name, load_timetables())
        own = {key: item for groups in teaching.values() for key, item in groups.items()} if subject in teaching else {}
    if not keys <= own.keys():
        raise CabinetError('not_your_group', 'You can write only to your own groups.', 403)
    return [own[key] for key in sorted(keys)]


def clean_files(user, data, model, owner=None, folder=cabinet_files.POSTS):
    """Files to keep (by id) and new ones (by the path they were uploaded to).

    `model` is the kind of file, `owner` what has files already.
    """
    items = data.get('files') or []
    if not isinstance(items, list) or not all(isinstance(item, dict) for item in items):
        raise CabinetError('invalid', 'files must be a list.')
    if len(items) > cabinet_files.MAX_FILES_PER_POST:
        raise CabinetError('too_many_files', f'Add at most {cabinet_files.MAX_FILES_PER_POST} files.')

    existing = {file.id: file for file in owner.files.all()} if owner else {}
    kept, added = set(), []
    for item in items:
        if item.get('id') in existing:
            kept.add(item['id'])
            continue
        name = clean_text(item, 'name', 200, required=True)
        path = str(item.get('path') or '')
        if not cabinet_files.is_own_path(user, path, folder) or not cabinet_files.get_extension(name):
            raise CabinetError('invalid', 'This file was not uploaded here.')
        if model.objects.filter(path=path).exists():
            raise CabinetError('invalid', 'This file is already used.')
        added.append(model(name=name, path=path, size=max(_number(item.get('size')), 0)))
    removed = [file for file_id, file in existing.items() if file_id not in kept]
    return added, removed, len(kept) + len(added)


def _key(day, lesson, subject):
    # The rooms too: halves of a group often have the same subject at the same
    # time with different professors.
    return day, lesson['first'], subject, tuple(sorted(lesson['rooms']))


def _lesson_key(post):
    return _key(post.lesson_date, post.change['lesson'], post.subject)


def _is_room_taken(timetables, day, first, last, room, *, except_lesson):
    timetable = get_timetable_on(timetables, day)
    lessons = [item for item in timetable['lessons'] if item['day'] == day.weekday()] if timetable else []
    for item in lessons:
        is_same = _key(day, item, item['subject']) == except_lesson
        if room in item['rooms'] and _overlaps(item, first, last) and not is_same:
            return True
    changes = GroupPost.objects.filter(kind=Kinds.CHANGE, change__to__date=day.isoformat(), change__to__room=room)
    return any(
        _overlaps(post.change['to'], first, last) and _lesson_key(post) != except_lesson for post in changes
    )


def _clean_change(user, data):
    """The lesson as the timetable has it, and where it goes instead."""
    timetables = load_timetables()
    today = timezone.localdate()
    lesson_date = clean_date(data.get('lesson_date'))
    subject = clean_text(data, 'subject', 200)
    change = data.get('change') if isinstance(data.get('change'), dict) else {}
    first = _number(change.get('first'))
    timetable = get_timetable_on(timetables, lesson_date)
    lesson = next(
        (
            item
            for item in (timetable['lessons'] if timetable else [])
            if item['day'] == lesson_date.weekday()
            and item['first'] == first
            and item['subject'] == subject
            and user.teacher_name in item['teachers']
        ),
        None,
    )
    if lesson is None:
        raise CabinetError('lesson_not_found', 'This lesson is not in your timetable.')
    if not today <= lesson_date <= today + timedelta(days=CHANGE_DAYS):
        raise CabinetError('lesson_passed', 'This lesson can no longer be changed.')

    length = lesson['last'] - lesson['first']
    result = {
        'type': change.get('type'),
        'lesson': {
            'first': first,
            'last': lesson['last'],
            'start': _period(timetable, first)['start'],
            'end': _period(timetable, lesson['last'])['end'],
            'rooms': lesson['rooms'],
        },
        'to': None,
    }
    if result['type'] in ('room', 'moved'):
        day, new_first = lesson_date, first
        if result['type'] == 'moved':
            day, new_first = clean_date(change.get('date')), _number(change.get('to_first'))
            if not today <= day <= today + timedelta(days=CHANGE_DAYS):
                raise CabinetError('date_passed', 'Choose a day in the next three months.')
            if (day, new_first) == (lesson_date, first):
                raise CabinetError('same_time', 'The lesson is already at this time.')
        periods = get_timetable_on(timetables, day) or timetable
        room = clean_text(change, 'room', 80, required=True)
        if room not in {item['name'] for item in periods['rooms']}:
            raise CabinetError('room_required', 'Choose a room from the list.')
        if result['type'] == 'room' and lesson['rooms'] == [room]:
            raise CabinetError('same_room', 'The lesson is already in this room.')
        key = _key(lesson_date, lesson, subject)
        if _is_room_taken(timetables, day, new_first, new_first + length, room, except_lesson=key):
            raise CabinetError('room_taken', 'This room is taken at this time.')
        result['to'] = {
            'date': day.isoformat(),
            'first': new_first,
            'last': new_first + length,
            'start': _period(periods, new_first)['start'],
            'end': _period(periods, new_first + length)['end'],
            'room': room,
        }
    elif result['type'] != 'cancelled':
        raise CabinetError('invalid', 'Unknown change.')
    return subject, lesson_date, result, _lesson_audience(timetable, lesson)


def _clean_event(data):
    if not data.get('event_id'):
        return None
    event = Event.objects.filter(
        id=_number(data['event_id']), moderation_status=Event.ModerationStatuses.APPROVED,
    ).first()
    if event is None or event.event_date < timezone.localdate():
        raise CabinetError('event_not_found', 'Choose an upcoming event.')
    return event


def save_post(user, data, post=None):
    """Creates a post, or changes one. Tells the students when there is news for them."""
    kind = post.kind if post else data.get('kind')
    if kind not in Kinds.values:
        raise CabinetError('invalid', 'Unknown kind of post.')
    if kind in TEACHER_KINDS:
        require_teacher(user)

    now = timezone.now()
    is_new = post is None
    if kind == Kinds.CHANGE:
        if not is_new:
            raise CabinetError('invalid', 'Send a new change instead.')
        post = GroupPost(author=user, kind=kind, created_at=now)
        post.subject, post.lesson_date, post.change, audience = _clean_change(user, data)
        post.body = clean_text(data, 'body', MAX_BODY)
        added, removed = [], []
        news = post.change['type']
    else:
        post = post or GroupPost(author=user, kind=kind, created_at=now)
        event = post.event if not is_new else (_clean_event(data) if kind == Kinds.MESSAGE else None)
        post.event = event
        post.subject = '' if kind == Kinds.MESSAGE else clean_text(data, 'subject', 200, required=True)
        post.title = event.title if event else clean_text(data, 'title', 200, required=True)
        post.body = clean_text(data, 'body', MAX_BODY)
        audience = _clean_audience(user, data, kind, post.subject)
        added, removed, file_count = clean_files(user, data, GroupPostFile, None if is_new else post)
        news = {Kinds.MESSAGE: 'invitation' if event else 'message'}.get(kind, kind) if is_new else ''
        if kind == Kinds.TASK:
            due_on = clean_date(data.get('due_on'), 'due_required')
            if due_on != post.due_on:
                if due_on < timezone.localdate():
                    raise CabinetError('due_passed', 'The due date has already passed.')
                news = news or 'task_due'
            post.due_on = due_on
            # What has been handed in stays in view.
            has_answers = not is_new and post.answers.exists()
            post.takes_answers = has_answers or data.get('takes_answers') is True
        if kind == Kinds.MATERIAL and not file_count and not post.body:
            raise CabinetError('files_required', 'Add a file or a link.')

    with transaction.atomic():
        if kind == Kinds.CHANGE:
            # One lesson has one change: the latest, also when two professors share it.
            for other in GroupPost.objects.filter(kind=kind, lesson_date=post.lesson_date, subject=post.subject):
                if _lesson_key(other) == _lesson_key(post):
                    other.delete()
        post.updated_at = now
        if is_new:
            post.tracks_reads = kind in READ_KINDS
        post.save()
        if not is_new:
            post.audience.all().delete()
            GroupPostFile.objects.filter(id__in=[file.id for file in removed]).delete()
        GroupPostAudience.objects.bulk_create(
            GroupPostAudience(post=post, group_name=item.group, part=item.part, other_parts=item.other_parts)
            for item in audience
        )
        for file in added:
            file.post = post
        GroupPostFile.objects.bulk_create(added)

    cabinet_files.delete_files([file.path for file in removed])
    if news:
        notify_students(post, news)
    return get_posts(id=post.id)[0]


def delete_post(post):
    is_open_change = (
        post.kind == Kinds.CHANGE and post.lesson_date >= timezone.localdate()
    )
    if is_open_change:
        notify_students(post, 'as_planned')
    paths = [file.path for file in post.files.all()]
    paths += TaskAnswerFile.objects.filter(answer__post=post).values_list('path', flat=True)
    post.delete()
    cabinet_files.delete_files(paths)


def get_posts(**filters):
    return list(
        GroupPost.objects.filter(**filters)
        .select_related('author', 'event')
        .prefetch_related('audience', 'files')
        .order_by('-created_at', '-id')[:FEED_LIMIT]
    )


def get_feed(user):
    """Everything sent to this student's group, newest first."""
    if not user.study_group:
        return []
    since = timezone.now() - timedelta(days=FEED_DAYS)
    ids = GroupPostAudience.objects.filter(group_name=user.study_group, post__created_at__gte=since).values('post_id')
    return [post for post in get_posts(id__in=ids) if is_reader(post, user)]


def is_reader(post, user):
    return any(item.includes(user) for item in post.audience.all())


def get_readers(post):
    """The students it was sent to."""
    return map_readers([post])[post.id]


def map_readers(posts):
    """{post id: the students it was sent to}, in one query for any number of posts."""
    names = {item.group_name for post in posts for item in post.audience.all()}
    people = {}
    for user in AEMUser.objects.filter(is_active=True, study_group__in=names).select_related('settings'):
        people.setdefault(user.study_group, []).append(user)
    readers = {}
    for post in posts:
        found = {
            user.id: user
            for item in post.audience.all()
            for user in people.get(item.group_name, [])
            if user.id != post.author_id and item.includes(user)
        }
        readers[post.id] = list(found.values())
    return readers


def serialize_files(files):
    return [{'id': file.id, 'name': file.name, 'size': file.size} for file in files]


def serialize_post(post):
    event = post.event
    return {
        'id': post.id,
        'kind': post.kind,
        'subject': post.subject,
        'title': post.title,
        'body': post.body,
        'due_on': post.due_on,
        'takes_answers': post.takes_answers,
        'lesson_date': post.lesson_date,
        'change': post.change,
        'event': event
        and {
            'id': event.id,
            'title': event.title,
            'event_date': event.event_date,
            'start_time': event.start_time,
            'location': event.location,
        },
        'author': get_author_name(post),
        'audience': [{'name': item.group_name, 'part': item.part} for item in post.audience.all()],
        'files': serialize_files(post.files.all()),
        'created_at': post.created_at,
        'updated_at': post.updated_at,
    }


def get_author_name(post):
    is_from_teacher = post.kind in TEACHER_KINDS
    return (is_from_teacher and post.author.teacher_name) or post.author.full_name


def get_room_changes():
    """Rooms that lesson changes take, so that nobody else is offered them."""
    changes = GroupPost.objects.filter(
        kind=Kinds.CHANGE, change__to__date__gte=timezone.localdate().isoformat(),
    ).values_list('change', flat=True)
    return [change['to'] for change in changes]


def get_member_counts(groups):
    names = AEMUser.objects.filter(is_active=True, study_group__in=groups).values_list('study_group', flat=True)
    counts = dict.fromkeys(sorted(groups), 0)
    for name in names:
        counts[name] += 1
    return counts


# --- Telling people ----------------------------------------------------------

def get_language(user):
    try:
        return user.settings.language_code
    except UserSettings.DoesNotExist:
        return 'en'


def _notice_values(post, language):
    values = {
        'title': post.title,
        'subject': post.subject,
        'author': get_author_name(post),
        'body': post.body[:300],
        'note': post.body[:300],
    }
    if post.due_on:
        values['due'] = format_day(post.due_on, language)
    if post.change:
        lesson, new = post.change['lesson'], post.change['to']
        values['when'] = format_when(post.lesson_date, lesson['start'], lesson['end'], language)
        if new:
            values['room'] = new['room']
            values['new_when'] = format_when(date.fromisoformat(new['date']), new['start'], new['end'], language)
    if post.event:
        event = post.event
        values['when'] = format_when(event.event_date, f'{event.start_time:%H:%M}', f'{event.end_time:%H:%M}', language)
        values['place'] = event.location
    return values


def _link(post):
    if post.event_id:
        # The number lets the event page say that the invitation was seen.
        return f'/events/{post.event_id}?post={post.id}'
    if post.kind == Kinds.CHANGE:
        return '/timetable'
    return f'/timetable?tab={STUDENT_TABS[post.kind]}'


def send_notices(notices, link_url=''):
    """`notices`: [(user, title, message)]. One query, however many people there are."""
    now = timezone.now()
    Notification.objects.bulk_create(
        Notification(
            user=user,
            notification_type=Notification.Types.CABINET,
            title=title,
            message=message,
            link_url=link_url,
            created_at=now,
            updated_at=now,
        )
        for user, title, message in notices
    )


def notify_person(user, kind, link_url='', **values):
    title, message = get_text(kind, get_language(user), **values)
    send_notices([(user, title, message)], link_url)


def tell(post, kind, students):
    """A notification for these students. Returns {language: (title, message)}."""
    texts = {}
    for language in {get_language(user) for user in students}:
        texts[language] = get_text(kind, language, **_notice_values(post, language))
    send_notices([(user, *texts[get_language(user)]) for user in students], _link(post))
    return texts


def notify_students(post, kind):
    students = get_readers(post)
    texts = tell(post, kind, students)
    if post.kind == Kinds.CHANGE and _is_soon(post):
        email_students(students, texts)


def _is_soon(post):
    """A change for today or tomorrow cannot wait until the student opens the site."""
    days = [post.lesson_date]
    if post.change['to']:
        days.append(date.fromisoformat(post.change['to']['date']))
    return min(days) <= timezone.localdate() + timedelta(days=1)


def email_students(students, texts):
    if not settings.AEM_EMAIL_ENABLED:
        return
    for language, (title, message) in texts.items():
        addresses = [user.email for user in students if get_language(user) == language and user_wants_notifications(user)]
        for start in range(0, len(addresses), EMAIL_BATCH):
            batch = addresses[start:start + EMAIL_BATCH]
            try:
                EmailMessage(title, message, settings.DEFAULT_FROM_EMAIL, to=[], bcc=batch).send()
            except Exception:
                logger.exception('Could not email %s students.', len(batch))


# --- Professors and tutors ---------------------------------------------------

def _check_teacher_name(user, name):
    if name not in get_teacher_names(load_timetables()):
        raise CabinetError('teacher_not_found', 'This name is not in the timetable.')
    if AEMUser.objects.filter(teacher_name=name, teacher_confirmed_at__isnull=False).exclude(id=user.id).exists():
        raise CabinetError('teacher_taken', 'This professor already has a cabinet.')


def request_teacher(user, name):
    """The person says who they are; a super admin decides."""
    if user.is_teacher:
        raise CabinetError('already_teacher', 'Your cabinet is already open.')
    if name:
        _check_teacher_name(user, name)
    user.teacher_name = name
    user.teacher_confirmed_at = None
    user.updated_at = timezone.now()
    user.save(update_fields=['teacher_name', 'teacher_confirmed_at', 'updated_at'])


def set_teacher(user, name):
    """Super admin: opens the cabinet of professor `name`, or closes it. Says what happened."""
    was_teacher, was_asking = user.is_teacher, bool(user.teacher_name)
    if name:
        if was_teacher and user.teacher_name == name:
            return ''
        _check_teacher_name(user, name)
    elif not was_asking:
        return ''
    user.teacher_name = name
    user.teacher_confirmed_at = timezone.now() if name else None
    user.updated_at = timezone.now()
    user.save(update_fields=['teacher_name', 'teacher_confirmed_at', 'updated_at'])
    result = 'teacher_confirmed' if name else 'teacher_removed' if was_teacher else 'teacher_rejected'
    notify_person(user, result, '/cabinet' if name else '/profile')
    return result


def _check_groups(names):
    if names and not set(names) <= get_group_names(load_timetables()):
        raise CabinetError('group_not_found', 'This group is not in the timetable.')


def _clean_telegram(text):
    """"@name" and "https://t.me/name" are both "name"."""
    name = re.sub(r'^(https?://)?((t|telegram)\.me/)?@?', '', str(text or '').strip(), flags=re.IGNORECASE).rstrip('/')
    if name and not re.fullmatch(r'[A-Za-z][A-Za-z0-9_]{3,31}', name):
        raise CabinetError('telegram_invalid', 'Enter a Telegram name such as @username.')
    return name


def get_taken_groups(user):
    """Groups that have another tutor. Who it is stays between them and the super admins."""
    others = GroupCurator.objects.filter(user__is_active=True).exclude(user=user)
    return sorted(others.values_list('group_name', flat=True))


def _set_tutor_request(user, names):
    user.tutor_request = sorted(names)
    user.updated_at = timezone.now()
    user.save(update_fields=['tutor_request', 'updated_at'])


def request_tutor(user, names, telegram=None):
    """The person says which groups they are the tutor of; a super admin decides.

    `names` is the whole list, so a tutor may also ask for fewer groups. No names
    take the request back. The Telegram name needs nobody's confirmation.
    """
    names, current = {str(name) for name in names}, set(get_curator_groups(user))
    _check_groups(names - current)
    if telegram is not None:
        user.telegram = _clean_telegram(telegram)
        user.save(update_fields=['telegram'])
    _set_tutor_request(user, set() if names == current else names)


def answer_tutor(user, names):
    """Super admin: gives the person `names` out of the groups they asked for; no names decline."""
    names = {str(name) for name in names}
    with transaction.atomic():
        # The person may have changed or withdrawn the request in the meantime.
        asked = AEMUser.objects.select_for_update().values_list('tutor_request', flat=True).get(id=user.id)
        if not asked or not names <= set(asked):
            raise CabinetError('request_changed', 'The request has changed. Look at it again.', 409)
        added, removed = set_curator_groups(user, names) if names else ([], [])
        _set_tutor_request(user, [])
    if not added and not removed:
        notify_person(user, 'curator_rejected', '/profile')
    return added, removed


def set_curator_groups(user, names):
    """Super admin: the groups this person looks after. A group moves over from its old tutor."""
    names, current = {str(name) for name in names}, set(get_curator_groups(user))
    added, removed = sorted(names - current), sorted(current - names)
    _check_groups(added)
    if not added and not removed:
        return added, removed
    with transaction.atomic():
        GroupCurator.objects.filter(group_name__in=[*added, *removed]).delete()
        GroupCurator.objects.bulk_create(GroupCurator(group_name=name, user=user) for name in added)
        # Whatever the person asked for, the decision is made now.
        _set_tutor_request(user, [])
    if names:
        kind = 'curator_changed' if current else 'curator_assigned'
        notify_person(user, kind, '/cabinet', groups=', '.join(sorted(names)))
    return added, removed


def get_group_members(group_name):
    """The people of a group and the events they signed up for."""
    members = list(
        AEMUser.objects.filter(is_active=True, study_group=group_name)
        .prefetch_related('participations__event')
        .order_by('full_name', 'id')
    )
    return [
        {
            'id': member.id,
            'full_name': member.full_name,
            'email': member.email,
            'parts': member.study_parts,
            'is_confirmed': member.group_confirmed_at is not None,
            'events': [
                {
                    'id': item.event_id,
                    'title': item.event.title,
                    'event_date': item.event.event_date,
                    'came': item.checked_in_at is not None,
                }
                for item in member.participations.all()
                if item.status == item.Statuses.JOINED
            ],
        }
        for member in members
    ]


def confirm_members(group_name, ids):
    AEMUser.objects.filter(
        id__in=ids, study_group=group_name, group_confirmed_at__isnull=True,
    ).update(group_confirmed_at=timezone.now())


def remove_member(group_name, user_id):
    member = AEMUser.objects.filter(id=user_id, study_group=group_name).first()
    if member is None:
        raise CabinetError('member_not_found', 'This person is no longer in the group.', 404)
    # NULL makes the site ask for the group again.
    member.study_group, member.study_parts, member.group_confirmed_at = None, [], None
    member.updated_at = timezone.now()
    member.save(update_fields=['study_group', 'study_parts', 'group_confirmed_at', 'updated_at'])
    notify_person(member, 'left_group', '/profile', group=group_name)
