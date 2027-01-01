"""Studies in the admin panel: professors, groups and the state of the timetable."""

import logging
from datetime import timedelta

from django.db.models import Count, Max, Q
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response

from . import cabinet
from .cabinet_views import CabinetAPIView
from .models import AEMUser, GroupPost
from .timetable import get_fetched_at, refresh_timetables
from .views import full_admin_required

logger = logging.getLogger(__name__)

# The hourly job has missed a few times by then.
STALE_AFTER = timedelta(hours=3)


def find_problems(timetables, fetched_at):
    """What an admin should know about, as codes. A holiday between semesters is not a problem."""
    problems = []
    if fetched_at is None or timezone.now() - fetched_at > STALE_AFTER:
        problems.append('stale')
    if not timetables:
        problems.append('empty')
    elif all(item['is_exam'] for item in timetables):
        problems.append('only_exams')
    return problems


def count_problems():
    """For the menu of the admin panel."""
    fetched_at = get_fetched_at()
    # Without a copy, reading the timetable would make the panel wait for EduPage.
    return len(find_problems(cabinet.load_timetables(), fetched_at)) if fetched_at else 1


def _get_teachers(timetables):
    names = set(cabinet.get_teacher_names(timetables))
    missing = set(
        AEMUser.objects.filter(is_active=True, teacher_confirmed_at__isnull=False)
        .exclude(teacher_name='')
        .exclude(teacher_name__in=names)
        .values_list('teacher_name', flat=True),
    )
    return [
        {
            'name': name,
            'in_timetable': name in names,
            'subjects': [
                {'name': subject, 'groups': sorted(' '.join(filter(None, key)) for key in groups)}
                for subject, groups in sorted(cabinet.get_teaching(name, timetables).items())
            ],
        }
        for name in sorted(names | missing)
    ]


def _get_groups(timetables):
    counts = {
        row['study_group']: row
        for row in AEMUser.objects.filter(is_active=True)
        .exclude(study_group__isnull=True)
        .exclude(study_group='')
        .values('study_group')
        .annotate(students=Count('id'), confirmed=Count('id', filter=Q(group_confirmed_at__isnull=False)))
    }
    return [
        {
            'name': name,
            'students': counts.get(name, {}).get('students', 0),
            'confirmed': counts.get(name, {}).get('confirmed', 0),
        }
        for name in sorted(cabinet.get_group_names(timetables))
    ]


def _get_sent():
    """What every author has sent to groups: {user id: counts}."""
    kinds = GroupPost.Kinds
    rows = GroupPost.objects.values('author_id').annotate(
        tasks=Count('id', filter=Q(kind=kinds.TASK)),
        files=Count('id', filter=Q(kind=kinds.MATERIAL)),
        last=Max('created_at'),
    )
    return {str(row['author_id']): {'tasks': row['tasks'], 'files': row['files'], 'last': row['last']} for row in rows}


def serialize_study():
    fetched_at = get_fetched_at()
    timetables = cabinet.load_timetables() if fetched_at else []
    return {
        'teachers': _get_teachers(timetables),
        'groups': _get_groups(timetables),
        'sent': _get_sent(),
        'timetable': {
            'fetched_at': fetched_at,
            'problems': find_problems(timetables, fetched_at),
            'items': [
                {
                    'id': item['id'],
                    'title': item['title'],
                    'from': item['from'],
                    'to': item['to'],
                    'is_exam': item['is_exam'],
                    'teachers': len(item['teachers']),
                    'groups': len(item['groups']),
                    'lessons': len(item['lessons']),
                }
                for item in timetables
            ],
        },
    }


class AdminStudyAPIView(CabinetAPIView):
    """Super admins: professors, groups and the timetable in one answer."""

    def get(self, request):
        return full_admin_required(self.user) or Response(serialize_study())


class AdminTimetableRefreshAPIView(CabinetAPIView):
    """Reads EduPage now instead of waiting for the hourly job."""

    def post(self, request):
        refusal = full_admin_required(self.user)
        if refusal:
            return refusal
        try:
            refresh_timetables()
        except Exception as exc:  # network errors and unknown shapes end the same way
            logger.warning('The timetable was not renewed: %r', exc)
            return Response(
                {'detail': 'EduPage did not answer.', 'code': 'edupage_down'}, status=status.HTTP_502_BAD_GATEWAY,
            )
        return Response(serialize_study())
