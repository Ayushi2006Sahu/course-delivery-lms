-- Enums
CREATE TYPE "Role" AS ENUM ('INSTRUCTOR', 'LEARNER');
CREATE TYPE "CourseStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "ProgressStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED');

-- users
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role "Role" NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- courses
CREATE TABLE courses (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  status "CourseStatus" NOT NULL DEFAULT 'DRAFT',
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX courses_status_idx ON courses(status);
CREATE INDEX courses_category_idx ON courses(category);

-- lessons
CREATE TABLE lessons (
  id SERIAL PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  position INTEGER NOT NULL
);
CREATE INDEX lessons_course_id_position_idx ON lessons(course_id, position);

-- enrollments
CREATE TABLE enrollments (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  status "ProgressStatus" NOT NULL DEFAULT 'NOT_STARTED',
  enrolled_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_progress_at TIMESTAMP(3),
  completed_at TIMESTAMP(3),
  CONSTRAINT enrollments_user_id_course_id_key UNIQUE (user_id, course_id)
);
CREATE INDEX enrollments_status_last_progress_at_idx ON enrollments(status, last_progress_at);

-- lesson_progress
CREATE TABLE lesson_progress (
  id SERIAL PRIMARY KEY,
  enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  completed_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT lesson_progress_enrollment_id_lesson_id_key UNIQUE (enrollment_id, lesson_id)
);

-- activity_logs
CREATE TABLE activity_logs (
  id SERIAL PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  actor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  action TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX activity_logs_course_id_created_at_idx ON activity_logs(course_id, created_at);

-- alert_dismissals
CREATE TABLE alert_dismissals (
  id SERIAL PRIMARY KEY,
  enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  dismissed_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  dismissed_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX alert_dismissals_enrollment_id_dismissed_at_idx ON alert_dismissals(enrollment_id, dismissed_at);

-- Immutable activity log: UPDATE and DELETE raise an error
CREATE OR REPLACE FUNCTION prevent_activity_log_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'activity_logs is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER activity_logs_immutable
BEFORE UPDATE OR DELETE ON activity_logs
FOR EACH ROW EXECUTE FUNCTION prevent_activity_log_change();