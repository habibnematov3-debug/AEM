import logging

from django.db import connection

from .models import Notification


logger = logging.getLogger(__name__)


_NOTIFICATION_TYPES = ', '.join(f"'{value}'" for value in Notification.Types.values)

# Replaces the list of allowed notification types, but only when it is out of date.
NOTIFICATION_TYPES_STATEMENT = f"""
    DO $$
    BEGIN
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname = 'chk_notifications_type'
              AND conrelid = 'notifications'::regclass
              AND position('''{Notification.Types.CABINET.value}''' IN pg_get_constraintdef(oid)) > 0
        ) THEN
            ALTER TABLE notifications DROP CONSTRAINT IF EXISTS chk_notifications_type;
            ALTER TABLE notifications ADD CONSTRAINT chk_notifications_type
                CHECK (notification_type IN ({_NOTIFICATION_TYPES}));
        END IF;
    END $$
"""

# Professors, curators and what they send to study groups.
CABINET_SCHEMA_STATEMENTS = (
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS group_confirmed_at TIMESTAMPTZ NULL',
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS teacher_name VARCHAR(120) NOT NULL DEFAULT ''",
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS teacher_confirmed_at TIMESTAMPTZ NULL',
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS tutor_request JSONB NOT NULL DEFAULT '[]'",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram VARCHAR(32) NOT NULL DEFAULT ''",
    # Two people cannot both be the same professor.
    (
        'CREATE UNIQUE INDEX IF NOT EXISTS uq_users_confirmed_teacher '
        'ON users (teacher_name) WHERE teacher_confirmed_at IS NOT NULL'
    ),
    'CREATE INDEX IF NOT EXISTS idx_users_study_group ON users (study_group)',
    """
    CREATE TABLE IF NOT EXISTS group_curators (
        group_name VARCHAR(40) PRIMARY KEY,
        user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    'CREATE INDEX IF NOT EXISTS idx_group_curators_user ON group_curators (user_id)',
    """
    CREATE TABLE IF NOT EXISTS group_posts (
        id BIGSERIAL PRIMARY KEY,
        author_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        kind VARCHAR(20) NOT NULL,
        subject VARCHAR(200) NOT NULL DEFAULT '',
        title VARCHAR(200) NOT NULL DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        due_on DATE NULL,
        lesson_date DATE NULL,
        change JSONB NULL,
        event_id BIGINT NULL REFERENCES events (id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_group_posts_kind CHECK (kind IN ('task', 'material', 'change', 'message'))
    )
    """,
    'CREATE INDEX IF NOT EXISTS idx_group_posts_author ON group_posts (author_id, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_group_posts_lesson_date ON group_posts (lesson_date) WHERE lesson_date IS NOT NULL',
    """
    CREATE TABLE IF NOT EXISTS group_post_audience (
        id BIGSERIAL PRIMARY KEY,
        post_id BIGINT NOT NULL REFERENCES group_posts (id) ON DELETE CASCADE,
        group_name VARCHAR(40) NOT NULL,
        part VARCHAR(40) NOT NULL DEFAULT '',
        other_parts JSONB NOT NULL DEFAULT '[]'::jsonb,
        CONSTRAINT uq_group_post_audience UNIQUE (post_id, group_name, part)
    )
    """,
    'CREATE INDEX IF NOT EXISTS idx_group_post_audience_group ON group_post_audience (group_name, post_id)',
    """
    CREATE TABLE IF NOT EXISTS group_post_files (
        id BIGSERIAL PRIMARY KEY,
        post_id BIGINT NOT NULL REFERENCES group_posts (id) ON DELETE CASCADE,
        name VARCHAR(200) NOT NULL,
        size BIGINT NOT NULL,
        path VARCHAR(300) NOT NULL UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    'CREATE INDEX IF NOT EXISTS idx_group_post_files_post ON group_post_files (post_id)',
    # Homework handed in on the site. A row is one student's latest answer.
    'ALTER TABLE group_posts ADD COLUMN IF NOT EXISTS takes_answers BOOLEAN NOT NULL DEFAULT FALSE',
    """
    CREATE TABLE IF NOT EXISTS task_answers (
        id BIGSERIAL PRIMARY KEY,
        post_id BIGINT NOT NULL REFERENCES group_posts (id) ON DELETE CASCADE,
        user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        group_name VARCHAR(40) NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        submitted_at TIMESTAMPTZ NOT NULL,
        grade SMALLINT NULL,
        feedback TEXT NOT NULL DEFAULT '',
        checked_at TIMESTAMPTZ NULL,
        CONSTRAINT uq_task_answers UNIQUE (post_id, user_id),
        CONSTRAINT chk_task_answers_grade CHECK (grade BETWEEN 0 AND 100)
    )
    """,
    'CREATE INDEX IF NOT EXISTS idx_task_answers_user ON task_answers (user_id)',
    """
    CREATE TABLE IF NOT EXISTS task_answer_files (
        id BIGSERIAL PRIMARY KEY,
        answer_id BIGINT NOT NULL REFERENCES task_answers (id) ON DELETE CASCADE,
        name VARCHAR(200) NOT NULL,
        size BIGINT NOT NULL,
        path VARCHAR(300) NOT NULL UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    'CREATE INDEX IF NOT EXISTS idx_task_answer_files_answer ON task_answer_files (answer_id)',
    # Who has seen a message. Posts from before it was kept stay without readers.
    'ALTER TABLE group_posts ADD COLUMN IF NOT EXISTS tracks_reads BOOLEAN NOT NULL DEFAULT FALSE',
    'ALTER TABLE group_posts ADD COLUMN IF NOT EXISTS reminded_on DATE NULL',
    """
    CREATE TABLE IF NOT EXISTS group_post_reads (
        id BIGSERIAL PRIMARY KEY,
        post_id BIGINT NOT NULL REFERENCES group_posts (id) ON DELETE CASCADE,
        user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        read_at TIMESTAMPTZ NOT NULL,
        CONSTRAINT uq_group_post_reads UNIQUE (post_id, user_id)
    )
    """,
    'CREATE INDEX IF NOT EXISTS idx_group_post_reads_user ON group_post_reads (user_id)',
    # Closed on Supabase's own API, as below.
    'ALTER TABLE group_curators ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE group_posts ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE group_post_audience ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE group_post_files ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE group_post_reads ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE task_answers ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE task_answer_files ENABLE ROW LEVEL SECURITY',
    NOTIFICATION_TYPES_STATEMENT,
)

# Surveys, who has answered them, and the answers.
SURVEY_SCHEMA_STATEMENTS = (
    """
    CREATE TABLE IF NOT EXISTS surveys (
        id BIGSERIAL PRIMARY KEY,
        author_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        role VARCHAR(20) NOT NULL,
        title VARCHAR(200) NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        questions JSONB NOT NULL DEFAULT '[]'::jsonb,
        is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
        is_for_all BOOLEAN NOT NULL DEFAULT FALSE,
        show_results BOOLEAN NOT NULL DEFAULT TRUE,
        conclusion TEXT NOT NULL DEFAULT '',
        closes_on DATE NULL,
        published_at TIMESTAMPTZ NULL,
        closed_at TIMESTAMPTZ NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_surveys_role CHECK (role IN ('admin', 'curator', 'teacher')),
        CONSTRAINT chk_surveys_closes_on CHECK (published_at IS NULL OR closes_on IS NOT NULL)
    )
    """,
    'CREATE INDEX IF NOT EXISTS idx_surveys_author ON surveys (author_id)',
    'CREATE INDEX IF NOT EXISTS idx_surveys_published_at ON surveys (published_at DESC)',
    """
    CREATE TABLE IF NOT EXISTS survey_audience (
        id BIGSERIAL PRIMARY KEY,
        survey_id BIGINT NOT NULL REFERENCES surveys (id) ON DELETE CASCADE,
        group_name VARCHAR(40) NOT NULL,
        part VARCHAR(40) NOT NULL DEFAULT '',
        other_parts JSONB NOT NULL DEFAULT '[]'::jsonb,
        CONSTRAINT uq_survey_audience UNIQUE (survey_id, group_name, part)
    )
    """,
    'CREATE INDEX IF NOT EXISTS idx_survey_audience_group ON survey_audience (group_name, survey_id)',
    """
    CREATE TABLE IF NOT EXISTS survey_participants (
        id BIGSERIAL PRIMARY KEY,
        survey_id BIGINT NOT NULL REFERENCES surveys (id) ON DELETE CASCADE,
        user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        group_name VARCHAR(40) NOT NULL,
        answered_on DATE NOT NULL,
        CONSTRAINT uq_survey_participants UNIQUE (survey_id, user_id)
    )
    """,
    'CREATE INDEX IF NOT EXISTS idx_survey_participants_user ON survey_participants (user_id)',
    """
    CREATE TABLE IF NOT EXISTS survey_answers (
        id UUID PRIMARY KEY,
        survey_id BIGINT NOT NULL REFERENCES surveys (id) ON DELETE CASCADE,
        user_id BIGINT NULL REFERENCES users (id) ON DELETE CASCADE,
        group_name VARCHAR(40) NOT NULL,
        answers JSONB NOT NULL
    )
    """,
    'CREATE INDEX IF NOT EXISTS idx_survey_answers_survey ON survey_answers (survey_id)',
    'CREATE INDEX IF NOT EXISTS idx_survey_answers_user ON survey_answers (user_id) WHERE user_id IS NOT NULL',
    """
    CREATE TABLE IF NOT EXISTS survey_reminders (
        id BIGSERIAL PRIMARY KEY,
        survey_id BIGINT NOT NULL REFERENCES surveys (id) ON DELETE CASCADE,
        group_name VARCHAR(40) NOT NULL,
        sent_on DATE NOT NULL,
        CONSTRAINT uq_survey_reminders UNIQUE (survey_id, group_name, sent_on)
    )
    """,
    # Closed on Supabase's own API, as below.
    'ALTER TABLE surveys ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE survey_audience ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE survey_participants ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE survey_answers ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE survey_reminders ENABLE ROW LEVEL SECURITY',
)

# The last timetable read from EduPage, for all server instances. It has one row.
TIMETABLE_SCHEMA_STATEMENTS = (
    """
    CREATE TABLE IF NOT EXISTS timetable_copies (
        id SMALLINT PRIMARY KEY,
        timetables JSONB NOT NULL,
        fetched_at TIMESTAMPTZ NOT NULL
    )
    """,
    # Closed on Supabase's own API, as below.
    'ALTER TABLE timetable_copies ENABLE ROW LEVEL SECURITY',
)

# Email confirmation, password reset, session revocation, super admins and study
# groups. Shared with the bootstrap_schema command. Every statement is safe to run
# again, and code from before these columns existed keeps working on a database
# that has them.
AUTH_SCHEMA_STATEMENTS = (
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ NULL',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_version INTEGER NOT NULL DEFAULT 0',
    # Super admins are admins with more rights, so code that only knows the
    # role still treats them as admins.
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS is_super_admin BOOLEAN NOT NULL DEFAULT FALSE',
    # NULL: not asked yet. Empty: the person said they have no group.
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS study_group VARCHAR(40) NULL',
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS study_parts JSONB NOT NULL DEFAULT '[]'::jsonb",
    """
    CREATE TABLE IF NOT EXISTS email_codes (
        id BIGSERIAL PRIMARY KEY,
        public_id VARCHAR(64) NOT NULL UNIQUE,
        purpose VARCHAR(20) NOT NULL,
        email VARCHAR(254) NOT NULL,
        code_hash VARCHAR(64) NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        full_name VARCHAR(150) NOT NULL DEFAULT '',
        password_hash VARCHAR(128) NULL,
        language_code VARCHAR(10) NOT NULL DEFAULT 'en',
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_email_codes_purpose
            CHECK (purpose IN ('signup', 'password_reset'))
    )
    """,
    'CREATE INDEX IF NOT EXISTS idx_email_codes_created_at ON email_codes (created_at)',
    """
    CREATE TABLE IF NOT EXISTS auth_rate_limits (
        key VARCHAR(64) PRIMARY KEY,
        window_started_at TIMESTAMPTZ NOT NULL,
        hits INTEGER NOT NULL DEFAULT 0
    )
    """,
    # Supabase serves public tables over its own API; without a policy these
    # two stay closed there. The API server owns the tables and is not affected.
    'ALTER TABLE email_codes ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE auth_rate_limits ENABLE ROW LEVEL SECURITY',
)


def ensure_core_schema() -> bool:
    """Repair optional core schema extensions used by notifications and admin analytics."""
    if connection.vendor != 'postgresql':
        return False

    statements = (
        'ALTER TABLE events ADD COLUMN IF NOT EXISTS rejection_reason TEXT NULL',
        'ALTER TABLE events ADD COLUMN IF NOT EXISTS capacity INTEGER NULL',
        'ALTER TABLE participations ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ NULL',
        'ALTER TABLE participations ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ NULL',
        """
        CREATE TABLE IF NOT EXISTS notifications (
            id BIGSERIAL PRIMARY KEY,
            user_id BIGINT NOT NULL,
            event_id BIGINT NULL,
            notification_type VARCHAR(40) NOT NULL,
            title VARCHAR(200) NOT NULL,
            message TEXT NOT NULL,
            link_url VARCHAR(255) NULL,
            read_at TIMESTAMPTZ NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            CONSTRAINT fk_notifications_user
                FOREIGN KEY (user_id)
                REFERENCES users (id)
                ON DELETE CASCADE,
            CONSTRAINT fk_notifications_event
                FOREIGN KEY (event_id)
                REFERENCES events (id)
                ON DELETE CASCADE,
            CONSTRAINT chk_notifications_type
                CHECK (notification_type IN (""" + _NOTIFICATION_TYPES + """))
        )
        """,
        'ALTER TABLE notifications ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ NULL',
        'ALTER TABLE notifications ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()',
        (
            'CREATE INDEX IF NOT EXISTS idx_notifications_user_created_at '
            'ON notifications (user_id, created_at DESC)'
        ),
        (
            'CREATE INDEX IF NOT EXISTS idx_notifications_user_read_at '
            'ON notifications (user_id, read_at)'
        ),
        (
            'CREATE INDEX IF NOT EXISTS idx_participations_event_status_joined_at '
            'ON participations (event_id, status, joined_at)'
        ),
        *AUTH_SCHEMA_STATEMENTS,
        *CABINET_SCHEMA_STATEMENTS,
        *SURVEY_SCHEMA_STATEMENTS,
        *TIMETABLE_SCHEMA_STATEMENTS,
    )

    try:
        with connection.cursor() as cursor:
            for statement in statements:
                cursor.execute(statement)
        return True
    except Exception:
        logger.exception('Failed to auto-bootstrap core schema extensions')
        return False
