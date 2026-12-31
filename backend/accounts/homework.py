"""Homework handed in on the site: a student's answer and the professor's grade.

Only the student and the professor who gave the homework see an answer, its files
and its grade. A student may replace the answer until it has a grade.
"""
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from . import cabinet_files
from .cabinet import (
    CabinetError,
    Kinds,
    clean_files,
    clean_text,
    get_author_name,
    get_readers,
    is_reader,
    notify_person,
    require_teacher,
    serialize_files,
    serialize_post,
)
from .models import AEMUser, GroupPost, TaskAnswer, TaskAnswerFile

MAX_TEXT = 3000
MAX_GRADE = 100


def get_task(user, task_id):
    """Homework this student can hand in."""
    task = (
        GroupPost.objects.filter(id=task_id, kind=Kinds.TASK, takes_answers=True)
        .select_related('author')
        .prefetch_related('audience')
        .first()
    )
    if task is None or task.author_id == user.id or not is_reader(task, user):
        raise CabinetError('task_not_found', 'This homework is not there any more.', 404)
    return task


def save_answer(user, task, data):
    """Hands the homework in, or replaces what was handed in before."""
    note = clean_text(data, 'note', MAX_TEXT)
    with transaction.atomic():
        # Two clicks, or a click while the professor grades, wait for each other.
        AEMUser.objects.select_for_update().get(id=user.id)
        answer = TaskAnswer.objects.select_for_update().filter(post=task, user=user).first()
        if answer and answer.grade is not None:
            raise CabinetError('already_graded', 'This homework already has a grade.', 409)
        added, removed, file_count = clean_files(user, data, TaskAnswerFile, answer, cabinet_files.ANSWERS)
        if not file_count and not note:
            raise CabinetError('answer_required', 'Add a file or write an answer.')
        answer = answer or TaskAnswer(post=task, user=user)
        answer.group_name, answer.note = user.study_group, note
        # An earlier comment stays, so that both can see what had to be changed.
        answer.submitted_at, answer.checked_at = timezone.now(), None
        answer.save()
        TaskAnswerFile.objects.filter(id__in=[file.id for file in removed]).delete()
        for file in added:
            file.answer = answer
        TaskAnswerFile.objects.bulk_create(added)
    cabinet_files.delete_files([file.path for file in removed])
    return get_answers(id=answer.id)[0]


def _clean_grade(value):
    if value is None:
        return None
    if type(value) is not int or not 0 <= value <= MAX_GRADE:
        raise CabinetError('grade_invalid', f'A grade is a whole number from 0 to {MAX_GRADE}.')
    return value


def _is_version(answer, value):
    try:
        return parse_datetime(str(value or '')) == answer.submitted_at
    except ValueError:
        return False


def grade_answer(user, answer_id, data):
    """A grade, a comment or both. Without a grade the student may hand it in again."""
    require_teacher(user)
    grade, feedback = _clean_grade(data.get('grade')), clean_text(data, 'feedback', MAX_TEXT)
    if grade is None and not feedback:
        raise CabinetError('grade_required', 'Enter a grade or a comment.')
    with transaction.atomic():
        answer = TaskAnswer.objects.select_for_update().filter(id=answer_id, post__author=user).first()
        if answer is None:
            raise CabinetError('answer_not_found', 'This answer is not there any more.', 404)
        # The grade is for what the professor has read, not for a newer version.
        if not _is_version(answer, data.get('submitted_at')):
            raise CabinetError('answer_changed', 'The student has handed in a new version.', 409)
        is_new = (answer.grade, answer.feedback) != (grade, feedback)
        answer.grade, answer.feedback, answer.checked_at = grade, feedback, timezone.now()
        answer.save(update_fields=['grade', 'feedback', 'checked_at'])
    answer = get_answers(id=answer.id)[0]
    if is_new:
        task = answer.post
        notify_person(
            answer.user,
            'task_feedback' if grade is None else 'task_graded',
            '/timetable?tab=tasks',
            title=task.title,
            subject=task.subject,
            author=get_author_name(task),
            grade=grade,
            feedback=feedback[:300],
        )
    return answer


def get_answers(**filters):
    return list(
        TaskAnswer.objects.filter(**filters)
        .select_related('post__author', 'user__settings')
        .prefetch_related('files')
    )


def serialize_answer(answer):
    return {
        'id': answer.id,
        'note': answer.note,
        'files': serialize_files(answer.files.all()),
        'submitted_at': answer.submitted_at,
        # A later due date also counts for what is already handed in.
        'is_late': timezone.localdate(answer.submitted_at) > answer.post.due_on,
        'grade': answer.grade,
        'feedback': answer.feedback,
        'is_checked': answer.checked_at is not None,
    }


def get_roster(task):
    """Every student the homework is for, and what each has handed in."""
    answers = {answer.user_id: answer for answer in get_answers(post=task)}
    groups = {item.group_name for item in task.audience.all()}
    students = {user.id: user for user in get_readers(task)}
    # Somebody who has changed groups since keeps their answer.
    students.update({user_id: answer.user for user_id, answer in answers.items() if user_id not in students})
    rows = [
        {
            'id': user.id,
            'name': user.full_name,
            'group': answers[user.id].group_name if user.study_group not in groups else user.study_group,
            'answer': serialize_answer(answers[user.id]) if user.id in answers else None,
        }
        for user in students.values()
    ]
    return sorted(rows, key=lambda row: (row['group'], row['name'].casefold(), row['id']))


def serialize_own_posts(posts):
    """For the author: homework says how many have handed it in and how many wait for a grade."""
    tasks = [post for post in posts if post.takes_answers]
    people = {}
    names = {item.group_name for task in tasks for item in task.audience.all()}
    for user in AEMUser.objects.filter(is_active=True, study_group__in=names):
        people.setdefault(user.study_group, []).append(user)
    answered, waiting = {}, {}
    for task_id, user_id, checked_at in TaskAnswer.objects.filter(post__in=tasks).values_list(
        'post_id', 'user_id', 'checked_at',
    ):
        answered.setdefault(task_id, set()).add(user_id)
        waiting[task_id] = waiting.get(task_id, 0) + (checked_at is None)

    result = []
    for post in posts:
        row = {**serialize_post(post), 'answers': None}
        if post.takes_answers:
            handed_in = answered.get(post.id, set())
            readers = {
                user.id
                for item in post.audience.all()
                for user in people.get(item.group_name, [])
                if user.id != post.author_id and item.includes(user)
            }
            row['answers'] = {
                'total': len(readers | handed_in),
                'handed_in': len(handed_in),
                'waiting': waiting.get(post.id, 0),
            }
        result.append(row)
    return result


def serialize_feed(user, posts):
    """For a student: homework comes with their own answer."""
    ids = [post.id for post in posts if post.takes_answers]
    answers = {answer.post_id: serialize_answer(answer) for answer in get_answers(user=user, post__in=ids)}
    return [{**serialize_post(post), 'answer': answers.get(post.id)} for post in posts]
