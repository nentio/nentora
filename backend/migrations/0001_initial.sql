CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1)),
    role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
    theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('system', 'light', 'dark')),
    week_start TEXT NOT NULL DEFAULT 'monday' CHECK (week_start IN ('monday', 'sunday')),
    totp_secret BLOB,
    totp_pending_secret BLOB,
    totp_last_step INTEGER,
    disabled_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
) STRICT;

CREATE TABLE mfa_recovery_codes (
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    code_hash BLOB NOT NULL,
    PRIMARY KEY (user_id, code_hash)
) STRICT, WITHOUT ROWID;

CREATE TABLE sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash BLOB NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    user_agent TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
) STRICT;

CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE personal_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    parent_id INTEGER,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'none' CHECK (priority IN ('none', 'low', 'medium', 'high')),
    scheduled_date TEXT,
    deadline TEXT,
    recurrence TEXT,
    occurrence_date TEXT,
    next_occurrence_id INTEGER REFERENCES personal_tasks (id) ON DELETE SET NULL,
    completed_at TEXT,
    position INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (id, owner_id),
    FOREIGN KEY (parent_id, owner_id) REFERENCES personal_tasks (id, owner_id) ON DELETE CASCADE,
    CHECK (recurrence IS NULL OR (scheduled_date IS NOT NULL AND occurrence_date IS NOT NULL)),
    CHECK (parent_id IS NULL OR (scheduled_date IS NULL AND deadline IS NULL AND recurrence IS NULL))
) STRICT;

CREATE INDEX personal_tasks_open ON personal_tasks (owner_id, position) WHERE completed_at IS NULL AND parent_id IS NULL;
CREATE INDEX personal_tasks_completed ON personal_tasks (owner_id, completed_at DESC, id DESC) WHERE completed_at IS NOT NULL AND parent_id IS NULL;
CREATE INDEX personal_tasks_parent ON personal_tasks (parent_id, owner_id);
CREATE INDEX personal_tasks_next_occurrence ON personal_tasks (next_occurrence_id);

CREATE TABLE projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK (status IN ('planned', 'active', 'on_hold', 'completed')),
    start_date TEXT,
    target_date TEXT,
    archived_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    CHECK (start_date IS NULL OR target_date IS NULL OR start_date <= target_date)
) STRICT;

CREATE TABLE milestones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    target_date TEXT,
    completed_at TEXT,
    position INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (id, project_id)
) STRICT;

CREATE INDEX milestones_project ON milestones (project_id, position);

CREATE TABLE project_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    milestone_id INTEGER,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK (status IN ('idea', 'planned', 'in_progress', 'completed', 'discarded')),
    position INTEGER NOT NULL,
    created_by INTEGER NOT NULL REFERENCES users (id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (milestone_id, project_id) REFERENCES milestones (id, project_id) DEFERRABLE INITIALLY DEFERRED
) STRICT;

CREATE INDEX project_items_project ON project_items (project_id, position);
CREATE INDEX project_items_milestone ON project_items (milestone_id, project_id);
CREATE INDEX project_items_creator ON project_items (created_by);
