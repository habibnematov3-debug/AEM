"""Who has seen a tutor's message, and one reminder a day for those who have not.

Opening the message on the site counts, the bell alone does not. Messages sent
before this was kept (`tracks_reads` is false) say nothing about their readers.
"""
from django.db.models import Q
from django.utils import timezone

from . import cabinet
from .cabinet import CabinetError, Kinds
from .models import GroupPost, GroupPostRead
from .surveys import MAX_REMINDER_EMAILS

MAX_IDS = 100


def mark_read(user, ids):
    if not isinstance(ids, list) or not all(isinstance(item, int) for item in ids):
        raise CabinetError('invalid', 'ids must be a list of ids.')
    posts = GroupPost.objects.filter(id__in=ids[:MAX_IDS], tracks_reads=True).prefetch_related('audience')
    now = timezone.now()
    GroupPostRead.objects.bulk_create(
        [
            GroupPostRead(post=post, user=user, read_at=now)
            for post in posts
            if post.author_id != user.id and cabinet.is_reader(post, user)
        ],
        ignore_conflicts=True,
    )


def get_read_ids(user, posts):
    """The posts that are not new to this student."""
    read = set(GroupPostRead.objects.filter(user=user, post__in=posts).values_list('post_id', flat=True))
    return {post.id for post in posts if post.id in read or not post.tracks_reads}


def get_seen(posts):
    """{post id: {user id: when}}"""
    seen = {post.id: {} for post in posts}
    for post_id, user_id, read_at in GroupPostRead.objects.filter(post__in=posts).values_list('post_id', 'user_id', 'read_at'):
        seen[post_id][user_id] = read_at
    return seen


def count_reads(post, readers, seen):
    """For the author's card. `None` for a post that keeps no readers."""
    if not post.tracks_reads or post.kind != Kinds.MESSAGE:
        return None
    done = sum(user.id in seen for user in readers)
    return {
        'total': len(readers),
        'seen': done,
        'can_remind': done < len(readers) and post.reminded_on != timezone.localdate(),
    }


def get_readers(post):
    """Everybody a message was sent to, those who have not seen it first."""
    readers = cabinet.get_readers(post)
    seen = get_seen([post])[post.id]
    rows = [
        {'id': user.id, 'name': user.full_name, 'group': user.study_group, 'read_at': seen.get(user.id)}
        for user in readers
    ]
    rows.sort(key=lambda row: (row['read_at'] is not None, row['group'], row['name'].casefold(), row['id']))
    return {'students': rows, 'reads': count_reads(post, readers, seen)}


def remind(post):
    """Returns how many students were reminded; 0 when it was already done today."""
    if not post.tracks_reads or post.kind != Kinds.MESSAGE:
        raise CabinetError('invalid', 'This post keeps no readers.')
    seen = get_seen([post])[post.id]
    students = [user for user in cabinet.get_readers(post) if user.id not in seen]
    today = timezone.localdate()
    if not students:
        return 0
    # Two clicks at once send one reminder.
    if not GroupPost.objects.filter(Q(reminded_on__isnull=True) | Q(reminded_on__lt=today), id=post.id).update(reminded_on=today):
        return 0
    post.reminded_on = today
    texts = cabinet.tell(post, 'message_reminder', students)
    if len(students) <= MAX_REMINDER_EMAILS:
        cabinet.email_students(students, texts)
    return len(students)
