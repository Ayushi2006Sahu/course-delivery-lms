# Plan

## How I split the work

I worked in four sessions over four days (30 November to 3 December). The brief suggests about 12 hours spread over a week, and I had less calendar time than that, so I grouped the ten goals by dependency and built from the bottom up.

| Session | Date | What I planned | What actually happened | Hours (planned / actual) |
|---|---|---|---|---|
| 1 | 30 Nov | Setup, schema, accounts and roles, courses, lessons, publish rule, state machine | Did all of that, plus enrollment, learner progress, course list with search and paging, bulk enrolment, CSV export, activity log and comments. The database connection took by far the longest (see below). | 2 hours|
| 2 | 1 Dec | Enrollment, bulk enrol and CSV, search, progress, activity log | Inactivity alerts, dashboard, demo seed data, the whole React frontend, deployment to Render and Vercel, and a live test | 2.5 hours |
| 3 | 2 Dec | Dashboard, alerts, UI polish, seed data, deploy | Documentation: decisions, AI prompts, schema, architecture, plan | 3-4 hours |
| 4 | 3 Dec | Docs, submission file, final test | `SUBMISSION.md`, a last read of every doc, a final check of the live site [CHECK: update after you finish] | 2 hours |

The "planned" column is the plan I wrote on the first day. The backend went faster than that plan, because I put features in bigger batches. Setup and the database went slower.

## Order I built in, and why

1. **Database and connection first.** Everything depends on it, and it was the riskiest part of the setup. It was also where I lost the most time (below).
2. **Accounts and roles before any feature.** Every other route needs to know who is calling and what role they have, so this had to exist first. I enforce roles on the server from the start instead of adding them later.
3. **Courses, then lessons, then the two state machines.** The publish rule needs lessons to exist, so lessons came before publishing could really be tested. I wrote the allowed moves in one small file each, so the rules are easy to read and test.
4. **Every write adds a row to the activity log in the same transaction.** I did this from the first course route so I never had to go back and add history later.
5. **Enrollment and learner progress, then the course list.** The list needs enrollment counts and the learner's own progress.
6. **Bulk enrolment, CSV, activity log and comments.**
7. **Alerts and dashboard last on the backend.** They only read data the other features produce, so they were safest to build once everything else worked. I tested the alert rule by moving dates in the database by hand.
8. **Seed data before the frontend.** A frontend on an empty database tells me very little, so I filled the database first.
9. **Backend finished before the frontend started.** The frontend only calls routes I had already tested by hand.
10. **Deploy before polishing docs.** Hosting is where unexpected problems appear (build commands, environment variables, CORS), so I wanted time left to fix them.
11. **Documentation last.** This was a mistake against the brief's advice (see below).

## Estimates versus what happened

- **Database connection and Prisma:** I expected a short setup. It was the biggest overrun. Prisma Migrate failed on my Windows machine, I tried a connection string fix, the right pooler port, a shorter path and an SSL option, and finally stopped fighting it and applied the schema as SQL. That cost a large share of the first session 2 hours.
- **Backend features:** faster than planned, because the schema and the rules were settled before I wrote routes.
- **Frontend:** I planned a full day and it took less, because I kept the design simple (plain Tailwind, simple bars for the chart, no extra libraries).
- **Deployment:** one failed build (a typing mistake in the build command) and one CORS setting to add. About 60 minutes.
- **Documentation:** I had planned to write the docs as I went. I did not.

## What I cut when I ran short

- **All stretch ideas** (quizzes, certificates, discussion threads, prerequisites, video, ratings, learning paths, resources, email digest).
- **Automated tests.** I tested by hand against the API and the live site. This is the main thing I would add next.
- **Account extras:** password reset, email verification, login rate limiting.
- **Per-course ownership.** Any instructor can edit any course.
- **Enforcing lesson order** for learners, and un-enrolling a learner.
- **Front-end polish:** animations, a chart library, a UI kit.

I kept all ten required goals, tested each one on the running API, and preferred small features done properly over starting a stretch idea.

## What I would do differently

- Write each doc when the matching feature is built (for example one decision entry per feature) instead of at the end.
- Give the database setup a time limit, and fall back to plain SQL much earlier.
- Add a small set of automated tests for the state machines and the alert rule, because those are the rules the brief spells out most exactly.
