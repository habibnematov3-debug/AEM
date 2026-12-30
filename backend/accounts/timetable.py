"""The university's class timetable, read from its public EduPage.

EduPage has no official API. This reads the same data its public timetable page
loads (no sign-in) and turns it into a small, stable shape for our front end, so
a change on their side only has to be fixed here.
"""

import json
import logging
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from urllib.request import Request, urlopen

from django.core.cache import cache
from django.db import DatabaseError, transaction
from django.utils import timezone

from .models import TimetableCopy

logger = logging.getLogger(__name__)

BASE_URL = 'https://aut.edupage.org/timetable/server'
TIMEOUT_SECONDS = 8
MAX_TIMETABLES = 3
# Each server instance also keeps the timetable in memory for a while.
CACHE_KEY = 'edupage-timetable'
CACHE_SECONDS = 10 * 60
COPY_ID = 1
COPY_FRESH_FOR = timedelta(hours=2)


class TimetableUnavailable(Exception):
    """EduPage did not answer, or answered in a shape we do not know."""


def _post(path, args):
    request = Request(
        f'{BASE_URL}/{path}',
        data=json.dumps({'__args': args, '__gsh': '00000000'}).encode(),
        headers={'Content-Type': 'application/json', 'User-Agent': 'timetable-reader/1.0'},
    )
    with urlopen(request, timeout=TIMEOUT_SECONDS) as response:  # noqa: S310 - fixed https address
        return json.loads(response.read().decode('utf-8'))['r']


def _clean(value):
    return re.sub(r'\s+', ' ', str(value or '')).strip()


def parse_end_date(text):
    """The last day from "Fall V5 (20/11 - 17/12/2026)" or "20/11/2026-17/12/2026"."""
    match = re.search(r'-\s*(\d{1,2})/(\d{1,2})/(\d{4})\s*\)?\s*$', text or '')
    if not match:
        return None
    day, month, year = map(int, match.groups())
    try:
        return date(year, month, day)
    except ValueError:
        return None


def parse_room(short, name):
    """Splits "A-208" / "BIG 208-A (55)" into a label, a building and its seats."""
    short, name = _clean(short), _clean(name)
    seats = re.search(r'\((\d+)\)$', name)
    block = re.match(r'([A-F])-', short)
    result = {
        'name': short or name,
        'block': block.group(1) if block else '',
        'seats': int(seats.group(1)) if seats else None,
    }
    if block and not re.fullmatch(r'[A-F]-\d{3}', short):
        # Halls and studios: "C-CONFERENCE HAL" is cut short, the long name is not.
        label = re.sub(r'\s*\(\d+\)$', '', name)
        label = re.sub(rf'-{block.group(1)}$', '', label).strip()
        studio = re.fullmatch(r'([A-Z]+)_(\d+)_(\d+)', label)
        label = f'{studio.group(1)} {studio.group(2)}-{studio.group(3)}' if studio else label.capitalize()
        result['name'] = f'{label} ({block.group(1)})'
    return result


def normalize_timetable(summary, payload):
    tables = {table['id']: table['data_rows'] for table in payload['dbiAccessorRes']['tables']}
    periods = [
        {'n': int(row['period']), 'start': row['starttime'], 'end': row['endtime']}
        for row in tables['periods']
        if row.get('starttime') and row.get('endtime')
    ]
    periods.sort(key=lambda period: period['n'])
    last_period = periods[-1]['n']

    subjects = {row['id']: _clean(row.get('name') or row.get('short')) for row in tables['subjects']}
    teachers = {row['id']: _clean(row.get('short') or row.get('name')) for row in tables['teachers']}
    classes = {row['id']: _clean(row.get('name') or row.get('short')) for row in tables['classes']}
    rooms = {row['id']: parse_room(row.get('short'), row.get('name')) for row in tables['classrooms']}
    parts = {
        row['id']: (row['classid'], '' if row.get('entireclass') else _clean(row.get('name')))
        for row in tables['groups']
    }
    details = {row['id']: row for row in tables['lessons']}

    lessons = []
    for card in tables['cards']:
        lesson = details.get(card.get('lessonid'))
        if lesson is None or not str(card.get('period') or '').isdigit():
            continue
        first = int(card['period'])
        last = min(first + max(int(lesson.get('durationperiods') or 1), 1) - 1, last_period)
        class_parts = {class_id: '' for class_id in lesson.get('classids', [])}
        for group_id in lesson.get('groupids', []):
            class_id, part = parts.get(group_id, (None, ''))
            if class_id in class_parts and part:
                class_parts[class_id] = part
        for day, is_on in enumerate(str(card.get('days') or '')):
            if is_on != '1':
                continue
            lessons.append(
                {
                    'day': day,
                    'first': first,
                    'last': last,
                    'subject': subjects.get(lesson.get('subjectid'), ''),
                    'teachers': [teachers[key] for key in lesson.get('teacherids', []) if teachers.get(key)],
                    'rooms': [rooms[key]['name'] for key in card.get('classroomids', []) if key in rooms],
                    'groups': [
                        {'name': classes[key], 'part': part} for key, part in class_parts.items() if classes.get(key)
                    ],
                }
            )
    lessons.sort(key=lambda lesson: (lesson['day'], lesson['first'], lesson['subject']))

    # Halves of a group that are taught apart, e.g. [["Int", "Adv"]], so that a
    # student can pick their own. Only the ones this timetable really uses.
    used_parts = {(group['name'], group['part']) for lesson in lessons for group in lesson['groups'] if group['part']}
    choices = {}
    for division in tables.get('divisions', []):
        name = classes.get(division.get('classid'))
        names = [parts[key][1] for key in division.get('groupids', []) if key in parts and parts[key][1]]
        if any((name, part) in used_parts for part in names):
            choices.setdefault(name, []).append(names)

    text = _clean(summary.get('text'))
    settings = tables['globals'][0].get('settings', {}) if tables.get('globals') else {}
    end = parse_end_date(text) or parse_end_date(settings.get('m_strDateBellowTimeTable'))
    return {
        'id': str(summary['tt_num']),
        'title': re.sub(r'\s*\([^()]*\)$', '', text),
        'from': summary['datefrom'],
        'to': end.isoformat() if end else None,
        'is_exam': 'exam' in text.lower(),
        'periods': periods,
        'groups': [
            {'name': name, 'parts': choices.get(name, [])}
            for name in sorted({group['name'] for lesson in lessons for group in lesson['groups']})
        ],
        'teachers': sorted({name for lesson in lessons for name in lesson['teachers']}),
        'rooms': sorted(rooms.values(), key=lambda room: (room['block'], room['name'])),
        'lessons': lessons,
    }


def fetch_timetables():
    today = timezone.localdate()
    school_year = today.year if today.month >= 8 else today.year - 1
    listing = _post('ttviewer.js?__func=getTTViewerData', [None, school_year])['regular']
    summaries = [
        row
        for row in listing['timetables']
        if row.get('datefrom') and (not row.get('hidden') or row['tt_num'] == listing.get('default_num'))
    ]
    summaries = sorted(summaries, key=lambda row: row['datefrom'])[-MAX_TIMETABLES:]
    if not summaries:
        return []

    with ThreadPoolExecutor(max_workers=MAX_TIMETABLES) as pool:
        payloads = list(
            pool.map(lambda row: _post('regulartt.js?__func=regularttGetData', [None, str(row['tt_num'])]), summaries)
        )
    timetables = [normalize_timetable(row, payload) for row, payload in zip(summaries, payloads)]

    # Without its own last day, a timetable lasts until the next one starts.
    for current, following in zip(timetables, timetables[1:]):
        if current['to'] is None:
            current['to'] = (date.fromisoformat(following['from']) - timedelta(days=1)).isoformat()
    return timetables


def refresh_timetables():
    """Reads EduPage now and keeps the result for every server instance."""
    timetables = fetch_timetables()
    cache.set(CACHE_KEY, timetables, CACHE_SECONDS)
    try:
        with transaction.atomic():
            TimetableCopy.objects.update_or_create(
                id=COPY_ID, defaults={'timetables': timetables, 'fetched_at': timezone.now()},
            )
    except DatabaseError:
        logger.exception('The timetable copy could not be saved')
    return timetables


def _read_copy():
    try:
        with transaction.atomic():
            return TimetableCopy.objects.filter(id=COPY_ID).first()
    except DatabaseError:
        logger.exception('The timetable copy could not be read')
        return None


def get_timetables():
    """Timetables for the site.

    EduPage does not always answer our server, so pages are served from the copy
    in the database. An hourly job renews it; a request asks EduPage itself only
    when the copy is missing or that job has not managed to renew it.
    """
    timetables = cache.get(CACHE_KEY)
    if timetables is not None:
        return timetables

    copy = _read_copy()
    if copy is None or timezone.now() - copy.fetched_at > COPY_FRESH_FOR:
        try:
            return refresh_timetables()
        except Exception as exc:  # network errors and unknown shapes end the same way
            if copy is None:
                raise TimetableUnavailable from exc
            logger.warning('EduPage did not answer, the copy of %s is used: %r', copy.fetched_at, exc)
    cache.set(CACHE_KEY, copy.timetables, CACHE_SECONDS)
    return copy.timetables
