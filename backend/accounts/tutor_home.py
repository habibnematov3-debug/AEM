"""The first page of a tutor: what waits for them, and which students need a word.

A tutor sees that homework was not handed in, never the answers or the grades.
"""
from datetime import timedelta

from django.utils import timezone

from . import cabinet, reads, surveys
from .cabinet import CabinetError, Kinds
from .models import AEMUser, GroupPost, GroupPostAudience, TaskAnswer

# Older homework and messages are no longer news.
DAYS = 30


def _get_posts(groups, **filters):
    ids = GroupPostAudience.objects.filter(group_name__in=groups).values('post_id')
    return cabinet.get_posts(id__in=ids, **filters)


def get_home(user):
    groups = cabinet.get_curator_groups(user)
    if not groups:
        raise CabinetError('no_cabinet', 'You do not have a cabinet.', 403)
    now, today = timezone.now(), timezone.localdate()
    since = today - timedelta(days=DAYS)
    people = list(
        AEMUser.objects.filter(is_active=True, study_group__in=groups).exclude(id=user.id).order_by('full_name', 'id')
    )

    tasks = _get_posts(groups, kind=Kinds.TASK, takes_answers=True, due_on__gte=since, due_on__lt=today)
    handed_in = set(TaskAnswer.objects.filter(post__in=tasks).values_list('post_id', 'user_id'))
    # Everybody gets a day to open a message.
    messages = cabinet.get_posts(
        author=user, kind=Kinds.MESSAGE, tracks_reads=True,
        created_at__gte=now - timedelta(days=DAYS), created_at__lte=now - timedelta(days=1),
    )
    seen = reads.get_seen(messages)

    students = []
    for person in people:
        missed = [
            {'title': task.title, 'subject': task.subject, 'due_on': task.due_on}
            for task in tasks
            if (task.id, person.id) not in handed_in and task.author_id != person.id and cabinet.is_reader(task, person)
        ]
        unseen = [
            {'title': post.title}
            for post in messages
            if person.id not in seen[post.id] and cabinet.is_reader(post, person)
        ]
        if missed or unseen:
            students.append(
                {
                    'id': person.id,
                    'name': person.full_name,
                    'email': person.email,
                    'group': person.study_group,
                    'missed': missed,
                    'unseen': unseen,
                }
            )
    students.sort(key=lambda row: (-len(row['missed']), -len(row['unseen'])))

    # A lesson that comes today may have moved from an earlier or a later day.
    changes = _get_posts(groups, kind=Kinds.CHANGE, lesson_date__gte=today - timedelta(days=cabinet.CHANGE_DAYS))
    day = today.isoformat()
    return {
        'groups': [
            {
                'name': name,
                'students': sum(person.study_group == name for person in people),
                'unconfirmed': sum(person.study_group == name and person.group_confirmed_at is None for person in people),
            }
            for name in groups
        ],
        'surveys': surveys.get_open_for_tutor(user, groups),
        'students': students,
        # For today's lessons only.
        'changes': [
            cabinet.serialize_post(post)
            for post in changes
            if post.lesson_date == today or (post.change['to'] or {}).get('date') == day
        ],
    }
