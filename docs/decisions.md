# Decisions

Each entry: what I chose, what I rejected, why, and what I would change at larger scale.
Decisions 4 and 5 are ones I reversed while building.

## 1. PostgreSQL with Prisma, not a document database

- **Chose:** PostgreSQL (Supabase) with Prisma as the ORM.
- **Rejected:** a document database such as MongoDB. [CHECK: write what you actually considered]
- **Why:** The brief is full of rules a relational database enforces directly: one enrollment per learner per course (`UNIQUE(user_id, course_id)`), lessons that belong to exactly one course (foreign key), many-to-many learners and courses. Constraints in the database hold even if my application code has a bug.
- **Trade-off:** Schema changes need SQL. See decision 4.

## 2. Comments live in the activity log, not in a separate table

- **Chose:** one `activity_logs` table. A comment is a row with `action = 'COMMENT'`.
- **Rejected:** my first plan, a separate `comments` table.
- **Why:** The brief wants one history per course that includes comments and cannot be changed afterwards. One table means one timeline, one ordering, and one immutability rule instead of two.
- **Trade-off:** Learners must only see comments, not the whole log, so the API filters by action for learners.

## 3. The log is immutable in two places

- **Chose:** a PostgreSQL trigger on `activity_logs` that raises an error on `UPDATE` and `DELETE`, plus no edit or delete routes in the API.
- **Rejected:** relying on the application alone.
- **Why:** The brief says nobody can change the log, including the instructor. A trigger also stops me, a future bug, or someone using the database directly. I tested it in the SQL editor and the error appears.
- **Known gap:** a row-level trigger does not stop `TRUNCATE`, and a database owner could drop the trigger. At larger scale I would revoke those privileges from the application's database user and add a statement-level trigger.

## 4. Reversed: Prisma Migrate replaced by a SQL file applied in the Supabase SQL editor

- **First plan:** `prisma migrate dev` for all schema changes.
- **What happened:** On my Windows machine the migrate command first crashed (the schema engine exited with a Windows access violation), then kept failing with P1001 "can't reach database" even though the network test succeeded and the project was healthy.
- **Chose:** write the schema as plain SQL (`backend/prisma/init.sql`), run it in the Supabase SQL editor, and keep Prisma only as the query client (`prisma generate`).
- **Why:** Time was short. A SQL file also let me add the trigger, which Prisma's schema language cannot express.
- **Trade-off:** `schema.prisma` and `init.sql` can drift apart, and there is no migration history. At larger scale I would fix the tooling problem (or run migrations from CI) and use real migrations.

## 5. Reversed: no `UNIQUE(course_id, position)` on lessons

- **First plan:** a unique constraint on lesson position within a course.
- **Reversed because:** swapping two lessons passes through a state where two rows share a position, and the database rejects it.
- **Chose:** a plain index on `(course_id, position)`. Reordering sends the full list of lesson ids, the server checks that it contains every lesson of the course exactly once, and rewrites positions 1..n inside one transaction. Deleting a lesson closes the gap the same way.
- **Trade-off:** the database no longer guarantees unique positions, my code does. A deferrable unique constraint would give both.

## 6. Progress state is decided by the server, never sent by the browser

- **Chose:** a learner only says "I finished this lesson". The server records it and moves the enrollment Not started → In progress → Completed in one transaction. A small function lists the allowed moves, and anything else returns 409.
- **Rejected:** an endpoint where the client sends the new status.
- **Why:** The brief says illegal moves are rejected by the server. If the client cannot name a status, it cannot ask for an illegal one. NOT_STARTED never jumps to COMPLETED, even in a one-lesson course.
- **Also:** status updates use `WHERE status = <old status>`, so two simultaneous requests cannot both succeed.

## 7. Inactivity alerts are calculated, with no stored alert flag and no scheduled job

- **Chose:** an alert exists when the enrollment is IN_PROGRESS, `last_progress_at` is more than 14 days old, the course is published, and there is no dismissal newer than `last_progress_at`. Dismissals are kept, never deleted.
- **Rejected:** a daily job that creates and clears alert rows.
- **Why:** After a dismissal, any new progress moves `last_progress_at` past the dismissal time, and 14 quiet days later the alert is back. This matches the brief's "reappears" rule with no extra moving parts, and the rule is written in one place (`lib/alerts.js`) used by the list, the badge count and the dismiss action.
- **Trade-off:** the query runs on every request. The index on `(status, last_progress_at)` helps; at 100x I would cache the count.
- **Judgement call:** a dismissal applies to everyone, not per instructor. `dismissed_by` is recorded.

## 8. Role checks are placed on each route

- **Mistake I made:** I put `router.use(requireRole("INSTRUCTOR"))` at the top of the bulk-enrol router. That router was mounted at `/api`, so it also blocked learners from the comments and activity routes mounted after it. My test showed a learner getting 403 when posting a comment.
- **Chose:** `requireAuth` and `requireRole(...)` written on every route.
- **Why:** It is a little repetitive, but a route's permission is visible on the same line as the route.

## 9. Public sign-up always creates a learner

- **Chose:** `/register` ignores any role in the request and creates a LEARNER. Instructors come from a seed script.
- **Rejected:** letting the sign-up form choose a role.
- **Why:** Otherwise anyone could make themselves an instructor.

## 10. "Learners in progress" counts distinct learners

- **Chose:** the headline counts each learner once, even if they are in progress on several courses. The "by progress state" cards count enrollments.
- **Why:** The brief says "learners currently in progress". This is why the dashboard can show 4 learners and 7 in-progress enrollments at the same time.

## 11. Search, filters and paging all run on the server, and the filter state lives in the URL

- **Chose:** one `GET /courses` that applies search, category, status, instructor, sort and pagination in the database, and returns the total match count. The page keeps filters in the URL and waits 300 ms after typing before asking.
- **Rejected:** loading all courses and filtering in the browser (the brief forbids it).
- **Why:** A refreshed or shared link shows the same list. Learners never receive drafts or archived courses, because that filter is on the server.
- **Detail:** sorting adds `id` as a second key so pages do not shuffle.

## 12. Plain div bars for the 8-week chart, no chart library

- **Chose:** a few lines of JSX.
- **Why:** One simple bar chart does not justify a library, which adds bundle size and another thing that can break at deploy time.

## 13. JWT in `localStorage`, CORS limited to my frontend

- **Chose:** a signed token in the `Authorization` header, stored in `localStorage`. The server only accepts browser requests from the URL in `FRONTEND_URL`.
- **Rejected:** httpOnly cookies. They resist XSS better but add cross-site cookie and CORS configuration across three hosts.
- **Known risk:** a script injected into the page could read the token. React escapes output by default and I never inject raw HTML.

## 14. Backend runs through `tsx` and Prisma's `cjs` output

- **Chose:** `moduleFormat = "cjs"` in the Prisma generator and `tsx` to start the server. The backend is plain JavaScript.
- **Why:** The newer Prisma generator writes TypeScript files, and I did not want a compile step.
- **Trade-off:** a production build step would be cleaner.

## 15. Deployment: Supabase, Render, Vercel

- **Chose:** the free combination suggested in the brief. Secrets exist only in Render and Vercel environment variables.
- **Mistake on the way:** the first Render build failed because my build command was typed after the default `yarn` text, so Prisma received the command `generateyarn`. I read the build log and fixed the field.
- **Costs:** the free Render server sleeps after 15 minutes of inactivity, and a first request can take about a minute.