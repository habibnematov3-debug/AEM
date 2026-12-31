import uuid

from django.conf import settings
from django.contrib.auth.hashers import check_password, is_password_usable, make_password
from django.db import models
from django.utils import timezone


class AEMUser(models.Model):
    class Roles(models.TextChoices):
        STUDENT = 'student', 'Student'
        ORGANIZER = 'organizer', 'Organizer'
        ADMIN = 'admin', 'Admin'

    id = models.BigAutoField(primary_key=True)
    full_name = models.CharField(max_length=150)
    email = models.EmailField(max_length=254, unique=True)
    google_sub = models.CharField(max_length=255, unique=True, blank=True, null=True)
    password_hash = models.CharField(max_length=128)
    role = models.CharField(max_length=20, choices=Roles.choices, default=Roles.STUDENT)
    # Runs the whole admin panel; plain admins only look after events.
    is_super_admin = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    # The group in the university timetable. None: not asked yet; empty: has none.
    study_group = models.CharField(max_length=40, blank=True, null=True)
    # The halves of the group they are in, such as ["Int", "Group 1"].
    study_parts = models.JSONField(default=list, blank=True)
    # When the group's curator said this person really is in it.
    group_confirmed_at = models.DateTimeField(blank=True, null=True)
    # The professor's name in the university timetable. Until a super admin
    # confirms it, this is only what the person says about themself.
    teacher_name = models.CharField(max_length=120, blank=True, default='')
    teacher_confirmed_at = models.DateTimeField(blank=True, null=True)
    # The groups the person says they are the tutor of. Empty: nothing waits for
    # a super admin. The groups they really have are in GroupCurator.
    tutor_request = models.JSONField(default=list, blank=True)
    # A tutor's Telegram name without the @, shown only to the tutor's own groups.
    telegram = models.CharField(max_length=32, blank=True, default='')
    # When someone proved they can read this mailbox (Google, or an emailed code).
    # Empty only for password accounts made before codes existed.
    email_verified_at = models.DateTimeField(blank=True, null=True)
    # Part of every sign-in token; raising it signs the account out everywhere.
    auth_version = models.PositiveIntegerField(default=0)
    last_seen_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'users'
        managed = False

    def __str__(self):
        return f'{self.full_name} <{self.email}>'

    @classmethod
    def find_by_email(cls, email, *, lock=False):
        """The account of exactly this address, ignoring letter case.

        Always use this to decide whose account an address opens. A database
        may treat look-alike letters as equal when it ignores case (the
        dotless i in gma\u0131l.com and a plain i), and then a stranger's
        domain would find someone else's account.
        """
        address = email.strip().lower()
        users = cls.objects.select_for_update() if lock else cls.objects.all()
        matches = users.filter(email__iexact=address).order_by('id')
        return next((user for user in matches if user.email.lower() == address), None)

    @property
    def is_owner(self):
        normalized_email = (self.email or '').strip().lower()
        return bool(normalized_email and normalized_email in getattr(settings, 'AEM_OWNER_EMAILS', ()))

    @property
    def has_full_admin_access(self):
        return self.is_owner or (self.role == self.Roles.ADMIN and self.is_super_admin)

    @property
    def is_teacher(self):
        return bool(self.teacher_name and self.teacher_confirmed_at)

    def set_password(self, raw_password):
        self.password_hash = make_password(raw_password)

    def set_unusable_password(self):
        self.password_hash = make_password(None)

    def has_usable_password(self):
        return is_password_usable(self.password_hash)

    def check_password(self, raw_password):
        return check_password(raw_password, self.password_hash)

    def save(self, *args, **kwargs):
        if self.is_owner and self.role != self.Roles.ADMIN:
            self.role = self.Roles.ADMIN
            update_fields = kwargs.get('update_fields')
            if update_fields is not None:
                kwargs['update_fields'] = set(update_fields) | {'role'}
        super().save(*args, **kwargs)


class EmailCode(models.Model):
    """A one-time code sent to a mailbox, and the sign-up that waits for it."""

    class Purposes(models.TextChoices):
        SIGNUP = 'signup', 'Sign-up'
        PASSWORD_RESET = 'password_reset', 'Password reset'

    id = models.BigAutoField(primary_key=True)
    # Known only to the browser that asked for the code.
    public_id = models.CharField(max_length=64, unique=True)
    purpose = models.CharField(max_length=20, choices=Purposes.choices)
    email = models.EmailField(max_length=254)
    code_hash = models.CharField(max_length=64)
    attempts = models.PositiveIntegerField(default=0)
    # Sign-up only. No password hash means the address already had an account.
    full_name = models.CharField(max_length=150, blank=True, default='')
    password_hash = models.CharField(max_length=128, blank=True, null=True)
    language_code = models.CharField(max_length=10, default='en')
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'email_codes'
        managed = False


class AuthRateLimit(models.Model):
    """Request counter shared by all server instances (see auth_throttle.py)."""

    key = models.CharField(max_length=64, primary_key=True)
    window_started_at = models.DateTimeField()
    hits = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'auth_rate_limits'
        managed = False


class TimetableCopy(models.Model):
    """The last timetable read from EduPage, one row for all server instances (see timetable.py)."""

    id = models.PositiveSmallIntegerField(primary_key=True)
    timetables = models.JSONField()
    fetched_at = models.DateTimeField()

    class Meta:
        db_table = 'timetable_copies'
        managed = False


class UserSettings(models.Model):
    class Themes(models.TextChoices):
        LIGHT = 'light', 'Light'
        DARK = 'dark', 'Dark'

    id = models.BigAutoField(primary_key=True)
    user = models.OneToOneField(
        AEMUser,
        on_delete=models.CASCADE,
        related_name='settings',
        db_column='user_id',
    )
    notifications_enabled = models.BooleanField(default=True)
    theme = models.CharField(max_length=20, choices=Themes.choices, default=Themes.LIGHT)
    language_code = models.CharField(max_length=10, default='en')
    profile_image_url = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'settings'
        managed = False


class Event(models.Model):
    class ModerationStatuses(models.TextChoices):
        PENDING = 'pending', 'Pending'
        APPROVED = 'approved', 'Approved'
        REJECTED = 'rejected', 'Rejected'

    id = models.BigAutoField(primary_key=True)
    creator = models.ForeignKey(
        AEMUser,
        on_delete=models.CASCADE,
        related_name='created_events',
        db_column='creator_id',
    )
    title = models.CharField(max_length=200)
    description = models.TextField()
    category = models.CharField(max_length=100, default='general')
    location = models.CharField(max_length=200)
    image_url = models.TextField(blank=True, null=True)
    event_date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    moderation_status = models.CharField(
        max_length=20,
        choices=ModerationStatuses.choices,
        default=ModerationStatuses.PENDING,
    )
    rejection_reason = models.TextField(blank=True, null=True)
    capacity = models.PositiveIntegerField(blank=True, null=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'events'
        managed = False


class Participation(models.Model):
    class Statuses(models.TextChoices):
        JOINED = 'joined', 'Joined'
        WAITLISTED = 'waitlisted', 'Waitlisted'
        CANCELLED = 'cancelled', 'Cancelled'

    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(
        AEMUser,
        on_delete=models.CASCADE,
        related_name='participations',
        db_column='user_id',
    )
    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name='participations',
        db_column='event_id',
    )
    status = models.CharField(max_length=20, choices=Statuses.choices, default=Statuses.JOINED)
    joined_at = models.DateTimeField(default=timezone.now)
    checked_in_at = models.DateTimeField(blank=True, null=True)
    reminder_sent_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        db_table = 'participations'
        managed = False
        unique_together = (('user', 'event'),)


class EventLike(models.Model):
    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(
        AEMUser,
        on_delete=models.CASCADE,
        related_name='event_likes',
        db_column='user_id',
    )
    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name='likes',
        db_column='event_id',
    )
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'event_likes'
        managed = False
        unique_together = (('user', 'event'),)


class Notification(models.Model):
    class Types(models.TextChoices):
        EVENT_APPROVED = 'event_approved', 'Event approved'
        EVENT_REJECTED = 'event_rejected', 'Event rejected'
        PARTICIPATION_JOINED = 'participation_joined', 'Participation joined'
        PARTICIPATION_WAITLISTED = 'participation_waitlisted', 'Participation waitlisted'
        PARTICIPATION_CANCELLED = 'participation_cancelled', 'Participation cancelled'
        WAITLIST_PROMOTED = 'waitlist_promoted', 'Waitlist promoted'
        EVENT_REMINDER = 'event_reminder', 'Event reminder'
        ADMIN_BROADCAST = 'admin_broadcast', 'Admin broadcast'
        EVENT_UPDATED = 'event_updated', 'Event updated'
        EVENT_CANCELLED = 'event_cancelled', 'Event cancelled'
        CABINET = 'cabinet', 'From a professor, a curator or about a role'

    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(
        AEMUser,
        on_delete=models.CASCADE,
        related_name='notifications',
        db_column='user_id',
    )
    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name='notifications',
        db_column='event_id',
        blank=True,
        null=True,
    )
    notification_type = models.CharField(max_length=40, choices=Types.choices)
    title = models.CharField(max_length=200)
    message = models.TextField()
    link_url = models.CharField(max_length=255, blank=True, null=True)
    read_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'notifications'
        managed = False


class BroadcastMessage(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'draft', 'Draft'
        SCHEDULED = 'scheduled', 'Scheduled'
        SENT = 'sent', 'Sent'
        FAILED = 'failed', 'Failed'

    class RecipientFilter(models.TextChoices):
        ALL = 'all', 'All users'
        STUDENTS = 'students', 'Students'
        ORGANIZERS = 'organizers', 'Organizers'
        ADMINS = 'admins', 'Admins'

    class Priority(models.TextChoices):
        NORMAL = 'normal', 'Normal'
        HIGH = 'high', 'High'

    id = models.BigAutoField(primary_key=True)
    created_by = models.ForeignKey(
        AEMUser,
        on_delete=models.DO_NOTHING,
        related_name='broadcast_messages_created',
        db_column='created_by_id',
    )
    subject = models.CharField(max_length=200)
    body = models.TextField()
    recipient_filter = models.CharField(
        max_length=20,
        choices=RecipientFilter.choices,
        default=RecipientFilter.ALL,
    )
    priority = models.CharField(
        max_length=10,
        choices=Priority.choices,
        default=Priority.NORMAL,
    )
    template_key = models.CharField(max_length=40, blank=True, null=True)
    scheduled_at = models.DateTimeField(blank=True, null=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    sent_at = models.DateTimeField(blank=True, null=True)
    recipient_count = models.PositiveIntegerField(default=0)
    email_delivered_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'broadcast_messages'
        managed = False


class MessageDelivery(models.Model):
    id = models.BigAutoField(primary_key=True)
    broadcast_message = models.ForeignKey(
        BroadcastMessage,
        on_delete=models.DO_NOTHING,
        related_name='deliveries',
        db_column='broadcast_message_id',
    )
    user = models.ForeignKey(
        AEMUser,
        on_delete=models.DO_NOTHING,
        related_name='message_deliveries',
        db_column='user_id',
    )
    notification = models.ForeignKey(
        Notification,
        on_delete=models.DO_NOTHING,
        blank=True,
        null=True,
        related_name='broadcast_deliveries',
        db_column='notification_id',
    )
    email_sent = models.BooleanField(default=False)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'message_deliveries'
        managed = False


class AdminAuditLog(models.Model):
    class Actions(models.TextChoices):
        EVENT_DELETED = 'event_deleted', 'Event Deleted'
        EVENT_APPROVED = 'event_approved', 'Event Approved'
        EVENT_REJECTED = 'event_rejected', 'Event Rejected'
        USER_ROLE_CHANGED = 'user_role_changed', 'User Role Changed'
        USER_STATUS_CHANGED = 'user_status_changed', 'User Status Changed'
        EVENT_EDITED = 'event_edited', 'Event Edited'
        PARTICIPANT_REMOVED = 'participant_removed', 'Participant Removed'
        BROADCAST_SENT = 'broadcast_sent', 'Broadcast Sent'
        BROADCAST_SCHEDULED = 'broadcast_scheduled', 'Broadcast Scheduled'
        BROADCAST_CANCELLED = 'broadcast_cancelled', 'Broadcast Cancelled'
        TEACHER_CONFIRMED = 'teacher_confirmed', 'Teacher Confirmed'
        TEACHER_REJECTED = 'teacher_rejected', 'Teacher Rejected'
        TEACHER_REMOVED = 'teacher_removed', 'Teacher Removed'
        CURATOR_ASSIGNED = 'curator_assigned', 'Curator Assigned'
        CURATOR_REMOVED = 'curator_removed', 'Curator Removed'
        CURATOR_REJECTED = 'curator_rejected', 'Curator Rejected'
        SURVEY_SENT = 'survey_sent', 'Survey Sent'
        SURVEY_DELETED = 'survey_deleted', 'Survey Deleted'

    id = models.BigAutoField(primary_key=True)
    admin = models.ForeignKey(
        AEMUser,
        on_delete=models.DO_NOTHING,
        related_name='admin_actions',
        db_column='admin_id',
    )
    action = models.CharField(max_length=50, choices=Actions.choices)
    target_type = models.CharField(max_length=50)  # 'event', 'user', etc.
    target_id = models.BigIntegerField()
    target_details = models.JSONField(default=dict)  # Store event/user details for audit trail
    reason = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'admin_audit_logs'
        managed = False


class GroupCurator(models.Model):
    """Who looks after a study group: its "tutor" on the site. A group has one, a tutor may have several groups."""

    group_name = models.CharField(max_length=40, primary_key=True)
    user = models.ForeignKey(
        AEMUser,
        on_delete=models.CASCADE,
        related_name='curated_groups',
        db_column='user_id',
    )
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'group_curators'
        managed = False


class GroupPost(models.Model):
    """Anything a professor or a curator sends to study groups."""

    class Kinds(models.TextChoices):
        TASK = 'task', 'Homework'
        MATERIAL = 'material', 'Lesson files'
        CHANGE = 'change', 'Lesson change'
        MESSAGE = 'message', 'Message from the curator'

    id = models.BigAutoField(primary_key=True)
    author = models.ForeignKey(
        AEMUser,
        on_delete=models.CASCADE,
        related_name='group_posts',
        db_column='author_id',
    )
    kind = models.CharField(max_length=20, choices=Kinds.choices)
    subject = models.CharField(max_length=200, blank=True, default='')
    title = models.CharField(max_length=200, blank=True, default='')
    body = models.TextField(blank=True, default='')
    due_on = models.DateField(blank=True, null=True)
    # Homework only: students hand it in on the site.
    takes_answers = models.BooleanField(default=False)
    # Messages and lesson changes: the site keeps who has seen them.
    tracks_reads = models.BooleanField(default=False)
    reminded_on = models.DateField(blank=True, null=True)
    # Lesson changes only: the date of the lesson, and what happens to it.
    lesson_date = models.DateField(blank=True, null=True)
    change = models.JSONField(blank=True, null=True)
    # Curators' invitations only.
    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name='+',
        db_column='event_id',
        blank=True,
        null=True,
    )
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'group_posts'
        managed = False


class GroupAudience(models.Model):
    """One group, or one half of a group, that something is for."""

    group_name = models.CharField(max_length=40)
    part = models.CharField(max_length=40, blank=True, default='')
    # The other halves: students who chose one of these are left out.
    other_parts = models.JSONField(default=list, blank=True)

    class Meta:
        abstract = True

    def includes(self, user):
        if user.study_group != self.group_name:
            return False
        return not self.part or self.part in user.study_parts or not set(self.other_parts) & set(user.study_parts)


class GroupPostAudience(GroupAudience):

    id = models.BigAutoField(primary_key=True)
    post = models.ForeignKey(
        GroupPost,
        on_delete=models.CASCADE,
        related_name='audience',
        db_column='post_id',
    )

    class Meta:
        db_table = 'group_post_audience'
        managed = False
        unique_together = (('post', 'group_name', 'part'),)


class StoredFile(models.Model):
    name = models.CharField(max_length=200)
    size = models.BigIntegerField()
    # Where the file is in the private storage bucket.
    path = models.CharField(max_length=300, unique=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        abstract = True


class GroupPostFile(StoredFile):
    id = models.BigAutoField(primary_key=True)
    post = models.ForeignKey(
        GroupPost,
        on_delete=models.CASCADE,
        related_name='files',
        db_column='post_id',
    )

    class Meta:
        db_table = 'group_post_files'
        managed = False


class GroupPostRead(models.Model):
    """A student has opened a message."""

    id = models.BigAutoField(primary_key=True)
    post = models.ForeignKey(
        GroupPost,
        on_delete=models.CASCADE,
        related_name='reads',
        db_column='post_id',
    )
    user = models.ForeignKey(
        AEMUser,
        on_delete=models.CASCADE,
        related_name='+',
        db_column='user_id',
    )
    read_at = models.DateTimeField()

    class Meta:
        db_table = 'group_post_reads'
        managed = False
        unique_together = (('post', 'user'),)


class TaskAnswer(models.Model):
    """One student's homework. Handing it in again replaces it until it has a grade."""

    id = models.BigAutoField(primary_key=True)
    post = models.ForeignKey(
        GroupPost,
        on_delete=models.CASCADE,
        related_name='answers',
        db_column='post_id',
    )
    user = models.ForeignKey(
        AEMUser,
        on_delete=models.CASCADE,
        related_name='task_answers',
        db_column='user_id',
    )
    # The student's group then; they may have another one now.
    group_name = models.CharField(max_length=40)
    note = models.TextField(blank=True, default='')
    submitted_at = models.DateTimeField()
    grade = models.SmallIntegerField(blank=True, null=True)
    feedback = models.TextField(blank=True, default='')
    # NULL: the professor has not looked at this version yet.
    checked_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        db_table = 'task_answers'
        managed = False
        unique_together = (('post', 'user'),)


class TaskAnswerFile(StoredFile):
    id = models.BigAutoField(primary_key=True)
    answer = models.ForeignKey(
        TaskAnswer,
        on_delete=models.CASCADE,
        related_name='files',
        db_column='answer_id',
    )

    class Meta:
        db_table = 'task_answer_files'
        managed = False


class Survey(models.Model):
    """Questions for students, instead of a Google Form. `surveys.py` holds the rules."""

    class Roles(models.TextChoices):
        """Who the author sent it as; one person can be a professor and a curator."""

        ADMIN = 'admin', 'University'
        CURATOR = 'curator', 'Curator'
        TEACHER = 'teacher', 'Professor'

    id = models.BigAutoField(primary_key=True)
    author = models.ForeignKey(
        AEMUser,
        on_delete=models.CASCADE,
        related_name='surveys',
        db_column='author_id',
    )
    role = models.CharField(max_length=20, choices=Roles.choices)
    title = models.CharField(max_length=200, blank=True, default='')
    description = models.TextField(blank=True, default='')
    questions = models.JSONField(default=list, blank=True)
    is_anonymous = models.BooleanField(default=False)
    # Every student of the university; otherwise `audience` says who.
    is_for_all = models.BooleanField(default=False)
    # Students see the numbers after it closes.
    show_results = models.BooleanField(default=True)
    # What the author says came out of it.
    conclusion = models.TextField(blank=True, default='')
    # The last day to answer.
    closes_on = models.DateField(blank=True, null=True)
    # Empty: still a draft.
    published_at = models.DateTimeField(blank=True, null=True)
    closed_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'surveys'
        managed = False

    @property
    def state(self):
        if self.published_at is None:
            return 'draft'
        is_over = self.closed_at is not None or self.closes_on < timezone.localdate()
        return 'closed' if is_over else 'open'


class SurveyAudience(GroupAudience):
    id = models.BigAutoField(primary_key=True)
    survey = models.ForeignKey(
        Survey,
        on_delete=models.CASCADE,
        related_name='audience',
        db_column='survey_id',
    )

    class Meta:
        db_table = 'survey_audience'
        managed = False
        unique_together = (('survey', 'group_name', 'part'),)


class SurveyParticipant(models.Model):
    """Who has answered. Never says what they answered, and only the day they did."""

    id = models.BigAutoField(primary_key=True)
    survey = models.ForeignKey(
        Survey,
        on_delete=models.CASCADE,
        related_name='participants',
        db_column='survey_id',
    )
    user = models.ForeignKey(
        AEMUser,
        on_delete=models.CASCADE,
        related_name='+',
        db_column='user_id',
    )
    group_name = models.CharField(max_length=40)
    answered_on = models.DateField()

    class Meta:
        db_table = 'survey_participants'
        managed = False
        unique_together = (('survey', 'user'),)


class SurveyAnswer(models.Model):
    """One person's answers. In an anonymous survey nothing here leads to the
    person: no user, no time, and a random id that says nothing about the order."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4)
    survey = models.ForeignKey(
        Survey,
        on_delete=models.CASCADE,
        related_name='answers',
        db_column='survey_id',
    )
    user = models.ForeignKey(
        AEMUser,
        on_delete=models.CASCADE,
        related_name='+',
        db_column='user_id',
        blank=True,
        null=True,
    )
    group_name = models.CharField(max_length=40)
    answers = models.JSONField(default=dict)

    class Meta:
        db_table = 'survey_answers'
        managed = False


class SurveyReminder(models.Model):
    """A group is reminded of a survey at most once a day, whoever asks for it."""

    id = models.BigAutoField(primary_key=True)
    survey = models.ForeignKey(
        Survey,
        on_delete=models.CASCADE,
        related_name='reminders',
        db_column='survey_id',
    )
    group_name = models.CharField(max_length=40)
    sent_on = models.DateField()

    class Meta:
        db_table = 'survey_reminders'
        managed = False
        unique_together = (('survey', 'group_name', 'sent_on'),)
