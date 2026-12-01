# Schema

PostgreSQL on Supabase. The tables were created from `backend/prisma/init.sql` (run in the Supabase SQL editor, see decisions.md number 4). The app reads and writes through Prisma, with models in `backend/prisma/schema.prisma`.

## Relationships

```mermaid
erDiagram
  users ||--o{ courses : "creates (created_by)"
  courses ||--o{ lessons : contains
  users ||--o{ enrollments : "enrols in"
  courses ||--o{ enrollments : "has"
  enrollments ||--o{ lesson_progress : records
  lessons ||--o{ lesson_progress : "completed as"
  courses ||--o{ activity_logs : "has history"
  users ||--o{ activity_logs : "acts in"
  enrollments ||--o{ alert_dismissals : "dismissed for"
  users ||--o{ alert_dismissals : "dismissed by"
```

- **One-to-many:** user → courses (the instructor who made it), course → lessons, course → activity log entries, user → activity log entries, enrollment → lesson progress rows, lesson → lesson progress rows, enrollment → alert dismissals, user → alert dismissals.
- **Many-to-many:** learners and courses, through `enrollments`. A learner can be in any number of courses and a course can have any number of learners. The join table also carries data of its own (progress state and dates).
- A `lesson_progress` row is also a many-to-many link: an enrollment and a lesson it has finished.

## Enums

| Enum | Values |
|---|---|
| `Role` | INSTRUCTOR, LEARNER |
| `CourseStatus` | DRAFT, PUBLISHED, ARCHIVED |
| `ProgressStatus` | NOT_STARTED, IN_PROGRESS, COMPLETED |

## Tables

All ids are `SERIAL` (integer, auto-increment). All timestamps are `TIMESTAMP(3)` and stored in UTC. All foreign keys are `ON DELETE RESTRICT`, so nothing can be removed while something else points at it.

### users

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| name | text | not null |
| email | text | not null, **unique** (stored lowercase by the app) |
| password_hash | text | not null, bcrypt hash |
| role | Role | not null |
| created_at | timestamp | default now |

### courses

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| title | text | not null |
| description | text | not null |
| category | text | not null |
| status | CourseStatus | not null, default DRAFT |
| created_by | integer | not null, foreign key to users |
| created_at | timestamp | default now |
| updated_at | timestamp | default now, set by the app on every update |

Indexes: `status`, `category`.

### lessons

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| course_id | integer | not null, foreign key to courses |
| title | text | not null |
| content | text | not null |
| position | integer | not null, running order inside the course (1, 2, 3...) |

Index: `(course_id, position)`. Not unique, see decisions.md number 5.

### enrollments

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| user_id | integer | not null, foreign key to users |
| course_id | integer | not null, foreign key to courses |
| status | ProgressStatus | not null, default NOT_STARTED |
| enrolled_at | timestamp | default now |
| last_progress_at | timestamp | null until the first lesson is finished |
| completed_at | timestamp | null until the course is completed |

Constraint: **`UNIQUE (user_id, course_id)`**. Index: `(status, last_progress_at)`, which serves the inactivity alert query.

### lesson_progress

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| enrollment_id | integer | not null, foreign key to enrollments |
| lesson_id | integer | not null, foreign key to lessons |
| completed_at | timestamp | default now |

Constraint: **`UNIQUE (enrollment_id, lesson_id)`**, so a lesson can be finished once per enrollment.

### activity_logs

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| course_id | integer | not null, foreign key to courses |
| actor_id | integer | not null, foreign key to users |
| action | text | not null (CREATED, EDITED, PUBLISHED, ARCHIVED, RESTORED, LESSON_ADDED, LESSON_EDITED, LESSON_REMOVED, LESSONS_REORDERED, BULK_ENROLLED, ALERT_DISMISSED, COMMENT) |
| details | jsonb | optional, a snapshot of what happened (for example the old and new value of an edit, or the comment text) |
| created_at | timestamp | default now |

Index: `(course_id, created_at)`. **Append-only:** a `BEFORE UPDATE OR DELETE` trigger raises an error.

### alert_dismissals

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| enrollment_id | integer | not null, foreign key to enrollments |
| dismissed_by | integer | not null, foreign key to users |
| dismissed_at | timestamp | default now |

Index: `(enrollment_id, dismissed_at)`. Rows are never deleted: an alert is hidden while its latest dismissal is newer than the learner's `last_progress_at`.

## What the database enforces and what the application enforces

**In the database** (holds even if my code has a bug):

- Primary keys and foreign keys, with `RESTRICT`.
- One account per email, one enrollment per learner per course, one finished-lesson row per enrollment and lesson.
- Allowed values for role, course status and progress status (enums), and `NOT NULL` on required columns.
- The activity log cannot be updated or deleted (trigger).

**In the application** (checked by code, so a bug or a direct SQL change could break them):

- Which moves between states are legal (Draft → Published → Archived and back to Published, Not started → In progress → Completed). The enum only limits the values, not the order of moves.
- A course cannot be published with no lessons, and a published course cannot lose its last lesson.
- Who may do what (instructor and learner permissions), including that public sign-up only creates learners.
- Only learners can be enrolled, and only in published courses.
- Lesson positions are 1..n with no gaps and no duplicates (rewritten in a transaction on reorder and delete).
- The 14-day inactivity rule and the dismissal rule.
- `updated_at` is set by Prisma on each update. The SQL default only fills it on insert.
- Email is lowercased, comment length is limited to 1000 characters.

## Deliberate denormalisation

- **`enrollments.status`, `last_progress_at` and `completed_at`** could be derived from `lesson_progress` and the lesson count. I store them because the dashboard, the catalogue and the alert query filter on them constantly, and the alert rule needs a plain indexed date. The server updates them in the same transaction that writes the `lesson_progress` row.
- **`activity_logs.details`** copies values (a lesson title, the old and new text of an edit, the learner's email) instead of pointing at them. The log must keep saying what happened even after a lesson is renamed or deleted, and it can never be rewritten, so a snapshot is the right shape.
- **Not denormalised on purpose:** enrollment counts and lesson counts on courses are counted when needed, not stored, so they cannot go out of date.

## Known gaps

- `schema.prisma` and `init.sql` are two descriptions of the same schema and are kept in sync by hand.
- Deleting a lesson also deletes its `lesson_progress` rows, but does not recompute enrollment status. For example, a learner who had finished every remaining lesson stays In progress until they act again.
- A row-level trigger does not stop `TRUNCATE` (see decisions.md number 3).

## What breaks first at 100x the data

1. **Inactivity alerts and the badge.** The badge count is requested every minute by every open instructor tab, and the server loads all candidate enrollments into memory and filters the dismissal rule in JavaScript. At 100x this is the first thing to slow down. Fix: do the whole rule in one SQL query (`NOT EXISTS` over the latest dismissal), and cache the count for a short time.
2. **Course search.** It uses `ILIKE '%text%'` on title and description, which cannot use a normal index and scans every course. Sorting by enrollment count also counts enrollments per course on each request. Fix: a trigram index (`pg_trgm`) or full-text search, and a stored enrollment counter if sorting by it matters.
3. **Missing index on `enrollments(course_id)`.** The unique index starts with `user_id`, so "who is enrolled in this course" and the enrollment counts are not served well by it. Fix: add the index.
4. **Dashboard completions per week.** The server fetches every completion from the last 8 weeks and groups them in JavaScript. Fix: group in SQL.
5. **Activity log growth.** It only ever grows. Reads are limited to the latest 100 entries per course, but the table needs partitioning or archiving at large scale.
6. **Bulk enrolment** inserts one row at a time (limit 500 addresses). Fix: one batched insert.
7. **Offset pagination** gets slower on deep pages. Fix: keyset pagination.