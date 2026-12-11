"""Rules that run after an organizer edits or deletes an event.

- Changing what an approved event says (title, description, poster, category)
  sends it back to review, so approved content cannot be swapped afterwards.
- Changing when or where it happens notifies everyone joined or waitlisted.
- Raising capacity promotes students from the waitlist.
- Deleting an event notifies its attendees first.
"""

import logging

from django.db import transaction

from .models import Event, Notification, Participation
from .notifications import (
    create_in_app_notification,
    format_event_schedule,
    notify_participation_joined,
    notify_waitlist_promoted,
    send_notification_email,
    user_wants_notifications,
)
from .participation_ops import promote_next_waitlisted

logger = logging.getLogger(__name__)

CONTENT_FIELDS = ('title', 'description', 'image_url', 'category')
SCHEDULE_FIELDS = ('event_date', 'start_time', 'end_time', 'location')
TRACKED_FIELDS = CONTENT_FIELDS + SCHEDULE_FIELDS + ('capacity',)

ACTIVE_STATUSES = (Participation.Statuses.JOINED, Participation.Statuses.WAITLISTED)


def snapshot_event(event):
    return {field: getattr(event, field) for field in TRACKED_FIELDS}


def _normalized(value):
    # An empty poster may be stored as '' or NULL; treat both as "no poster".
    return '' if value is None else value


def _changed_fields(event, before):
    return {
        field
        for field, value in before.items()
        if field == 'capacity' and getattr(event, field) != value
        or field != 'capacity' and _normalized(getattr(event, field)) != _normalized(value)
    }


def _active_participations(event):
    return (
        Participation.objects.select_related('user')
        .filter(event_id=event.id, status__in=ACTIVE_STATUSES)
    )


def _notify(participations, *, event, notification_type, title, message, email_subject, email_body):
    count = 0
    for participation in participations:
        attendee = participation.user
        create_in_app_notification(
            user=attendee,
            event=event,
            notification_type=notification_type,
            title=title,
            message=message,
        )
        if user_wants_notifications(attendee):
            send_notification_email(
                subject=email_subject,
                message=f'Hello {attendee.full_name},\n\n{email_body}',
                recipient=attendee.email,
            )
        count += 1
    return count


def _promote_from_waitlist(event):
    """Fill newly opened seats from the waitlist, oldest request first."""
    promoted = []
    while True:
        if event.capacity is not None:
            joined = Participation.objects.filter(
                event_id=event.id,
                status=Participation.Statuses.JOINED,
            ).count()
            if joined >= event.capacity:
                break
        participation = promote_next_waitlisted(event.id)
        if participation is None:
            break
        promoted.append(participation)

    for participation in promoted:
        transaction.on_commit(lambda p=participation: notify_waitlist_promoted(p))
        transaction.on_commit(lambda p=participation: notify_participation_joined(p))
    return promoted


def apply_post_edit_rules(event, before, *, editor_is_admin=False):
    changed = _changed_fields(event, before)
    result = {'sent_back_to_review': False, 'attendees_notified': 0, 'promoted_from_waitlist': 0}

    if (
        changed & set(CONTENT_FIELDS)
        and event.moderation_status == Event.ModerationStatuses.APPROVED
        and not editor_is_admin
    ):
        event.moderation_status = Event.ModerationStatuses.PENDING
        event.rejection_reason = None
        event.save(update_fields=['moderation_status', 'rejection_reason'])
        result['sent_back_to_review'] = True
    elif (
        changed
        and event.moderation_status == Event.ModerationStatuses.REJECTED
        and not editor_is_admin
    ):
        # The organiser fixed a rejected event: send it back for review.
        event.moderation_status = Event.ModerationStatuses.PENDING
        event.rejection_reason = None
        event.save(update_fields=['moderation_status', 'rejection_reason'])
        result['sent_back_to_review'] = True

    if changed & set(SCHEDULE_FIELDS):
        schedule = format_event_schedule(event)
        result['attendees_notified'] = _notify(
            _active_participations(event),
            event=event,
            notification_type=Notification.Types.EVENT_UPDATED,
            title=f'Event updated: {event.title}',
            message=f'New details: {schedule} at {event.location}.',
            email_subject=f'Updated: {event.title}',
            email_body=(
                f'The details of "{event.title}" have changed.\n\n'
                f'When: {schedule}\nWhere: {event.location}\n\n'
                'Open AEM to see the event.'
            ),
        )

    old_capacity = before.get('capacity')
    capacity_grew = 'capacity' in changed and (
        event.capacity is None or (old_capacity is not None and event.capacity > old_capacity)
    )
    if capacity_grew:
        result['promoted_from_waitlist'] = len(_promote_from_waitlist(event))

    return result


def notify_event_cancelled(event):
    """Tell joined and waitlisted students before the event is deleted.

    The notification is stored without an event link because deleting the
    event would otherwise delete the notification too.
    """
    participations = list(_active_participations(event))
    schedule = format_event_schedule(event)
    return _notify(
        participations,
        event=None,
        notification_type=Notification.Types.EVENT_CANCELLED,
        title=f'Event cancelled: {event.title}',
        message=f'"{event.title}" ({schedule}) has been cancelled by its organizer.',
        email_subject=f'Cancelled: {event.title}',
        email_body=(
            f'"{event.title}" ({schedule}, {event.location}) has been cancelled.\n\n'
            'Your registration has been removed.'
        ),
    )
