# Submission

## Links

- **GitHub repository:** https://github.com/Ayushi2006Sahu/course-delivery-lms
- **Live application:** https://course-delivery-lms-one.vercel.app
- **API (backend):** https://course-delivery-lms.onrender.com (health check: `/api/health`)

## Demo credentials

| Role | Email | Password |
|---|---|---|
| Instructor | instructor@example.com | Instructor123 |
| Instructor (second) | instructor2@example.com | Instructor123 |
| Learner | aarav@example.com | Learner123 |
| Learner | diya@example.com | Learner123 |

More seeded learners (`rohan@`, `sneha@`, `karan@`, `meera@`, all `@example.com`, password `Learner123`) exist for trying bulk enrolment. Public sign-up on the login page always creates a learner.

These are demo accounts for this assessment only.

## Please read first: slow first load

Both free hosts go to sleep:

- The **API on Render** stops after about 15 minutes without traffic. The first request after that can take a minute or more. If the login seems stuck, wait and try again before assuming it is broken.
- The **database on Supabase** (free tier) can be paused after a period of inactivity. I tested the live site on 2 December, and it was working.

## What to try (about 5 minutes)

1. Log in as the instructor. The dashboard shows the headline numbers, enrollments by course and progress state, and completions over eight weeks. The Alerts link has a count badge.
2. Open **Courses**, search for `privacy`, filter by category, sort by enrollments, and move between pages.
3. Create a course and try to publish it with no lessons. The server refuses and explains why. Add lessons, reorder them, then publish.
4. On the course page, bulk enrol `aarav@example.com, nobody@example.com`. The result shows per address whether it was new, already enrolled or unknown. Export the progress as CSV.
5. Open **Alerts**, dismiss one, and watch the badge drop.
6. Log in as a learner, enrol in a course, mark lessons complete, and leave a comment. Try opening a draft course by its URL: it is not found.

## The ten goals

| # | Goal | Status | Where to look |
|---|---|---|---|
| 1 | Accounts and roles, enforced on the server | Done | `middleware/auth.js`, `routes/auth.js` |
| 2 | Courses: create, edit, archive, restore | Done | `routes/courses.js` |
| 3 | Lessons: add, edit, reorder, remove, shown in order | Done | `routes/lessons.js` |
| 4 | Course and progress states, publishing needs a lesson, other moves rejected | Done | `lib/courseStates.js`, `lib/progressStates.js` |
| 5 | Enrollment by instructor or learner, one list of my courses with progress | Done | `routes/enrollments.js` |
| 6 | Search, filters (category, status, instructor), sorting, paging with total, all on the server | Done | `GET /courses` in `routes/courses.js` |
| 7 | Bulk enrolment with per-address result, CSV export of progress | Done | `routes/bulk.js` |
| 8 | Dashboard with headline numbers, breakdowns and an eight-week chart | Done | `routes/dashboard.js`, `InstructorDashboard.jsx` |
| 9 | Immutable activity log with comments | Done, enforced by a database trigger | `routes/activity.js`, `backend/prisma/init.sql` |
| 10 | Inactivity alerts with badge, dismissal and reappearance | Done | `lib/alerts.js`, `routes/alerts.js` |

I did not build any of the stretch ideas.

## Known limitations

- **No automated tests.** I tested each feature by hand against the running API and the live site.
- Deleting a lesson does not recompute enrollment status for learners who had finished all the remaining lessons.
- No password reset, email verification or login rate limiting.
- Any instructor can edit any course.
- `schema.prisma` and `init.sql` are kept in sync by hand, because Prisma Migrate did not work on my machine (see `docs/decisions.md`, number 4).
- The seed data is dated relative to the day I ran it (1 December 2026), so numbers such as "completions this month" change as time passes.

## Stack

React 19, Vite and Tailwind on Vercel. Node.js and Express 5 on Render. PostgreSQL on Supabase, queried through Prisma. More detail in `docs/architecture.md`.

## Documentation

- `docs/architecture.md`: the pieces, how they talk, one request from end to end, what I left out
- `docs/schema.md`: tables, constraints, what the database enforces and what the code enforces, scaling limits
- `docs/plan.md`: order of work, estimates versus reality, what I cut
- `docs/decisions.md`: the decisions, including two I reversed
- `docs/ai-prompts.md`: the prompts I used, including the wrong outputs and how I fixed them

## Run it locally

Requires Node 22 and a PostgreSQL database.

```bash
# backend
cd backend
npm install
# create backend/.env with DATABASE_URL and JWT_SECRET (see below)
npx prisma generate
# create the tables: run backend/prisma/init.sql in your database's SQL editor
npx tsx prisma/seed.js
npm run dev            # http://localhost:4000

# frontend (second terminal)
cd frontend
npm install
npm run dev            # http://localhost:5173
```

Environment variables:

- Backend: `DATABASE_URL` (PostgreSQL connection string), `JWT_SECRET` (any long random string), `FRONTEND_URL` (optional, the allowed frontend address in production), `PORT` (optional)
- Frontend: `VITE_API_URL` (defaults to `http://localhost:4000/api`)

No keys or passwords are committed to the repository.

## How I used AI

I used Claude throughout. The full record, including where it was wrong and what I did about it, is in `docs/ai-prompts.md`.