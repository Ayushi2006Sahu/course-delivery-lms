# AI prompts

I used Claude (chat) as a pair-programming helper for the whole project: planning, code, debugging and docs. My original prompts were written in a mix of Hindi and English, so the quotes below are my own words translated into English. Code was copied into the project in small steps, and after each step I ran it and tested it before committing. Where the output was wrong, I say so.

## How I worked

- I asked for one step at a time, ran it, and pasted the real output back (errors, terminal results, screenshots).
- I tested every feature by hand against the running API (PowerShell requests as the instructor and as a learner) before moving on, and tested the deployed app in the browser.
- I committed after each working step, so the git history shows the order.
- [CHECK: add one honest sentence about what you studied or read yourself, for example a file you read line by line.]

## 1. Planning and schema

- Gave the brief, a screenshot of the docs folder, the recommended stack and my first list of 8 tables: *"Is this tech stack right? Initially I will keep these tables: users, courses, lessons, enrollments, lesson_progress, activity_logs, alert_dismissals, comments. Now tell me how to do it. I will do each thing as you tell me, from the start."*
- **What came back:** stack confirmed, and changes to my tables: add `created_by` to courses (needed for the instructor filter), add `last_progress_at` to enrollments (needed for inactivity alerts), and merge comments into the activity log.
- **I accepted** these because each one traced back to a requirement in the brief.
- **Wrong output:** the first answer suggested `UNIQUE(course_id, position)` on lessons. The next answer reversed it: swapping two lessons passes through a state with a duplicate position, and the database rejects it. I kept the reversed version (decisions.md, number 5).

## 2. Database connection and Prisma problems

- Pasted my `prisma7.config.ts` and asked: *"Is this all that is written in it so far?"* Then said I had put the Supabase string in `.env` and asked what to do next.
- Pasted the error `P1001: Can't reach database server at Ayu:5432`.
  - **What I learned:** my connection string was broken and the host had become `Ayu`. I did not understand the instruction about `[YOUR-PASSWORD]` and asked: *"What does that mean? How?"* The answer was that the brackets and the placeholder both have to be replaced by the real password. I fixed the string.
- Pasted a screenshot where `migrate dev` just sat there with nothing happening. **Cause:** I was on the transaction pooler port 6543. I switched to the session pooler on 5432.
- Pasted `Schema engine exited. exit code 3221225477`. **Suggestion:** move the project to a short path and install the Visual C++ runtime.
- Pasted `Test-NetConnection` output (`TcpTestSucceeded: True`) and a screenshot showing the Supabase project was healthy.
- **Wrong output and dead ends:** the AI said the short-path fix had worked, but my terminal still showed the old long path, so it had not. It later corrected itself. Adding `?sslmode=require` did not fix P1001 either. Reset password, session pooler, short path, C++ runtime and sslmode were all tried or suggested, and none fixed it.
- **What I did instead:** ran the schema as SQL in the Supabase SQL editor and kept the file in the repo (`backend/prisma/init.sql`), including the immutable-log trigger. See decisions.md, number 4.

## 3. Connecting the app to the database

- Pasted `package.json` and the top of `schema.prisma`. Got a `db.js` that uses the Prisma pg adapter and a small test script.
- **Wrong output 1:** `prisma.user` was undefined (*"Cannot read properties of undefined (reading 'count')"*). **Cause:** the `schema.prisma` I had pasted contained only the generator and datasource, with no models. I pasted the models and ran `prisma generate` again.
- **Wrong output 2:** the `?sslmode=require` I had added earlier made the pg library verify the certificate strictly, and Supabase's pooler certificate failed (*"self-signed certificate in certificate chain"*). **Fix:** remove `?sslmode=require` and let the `ssl` option in `db.js` apply.

## 4. Backend features

I asked for each part in turn and tested each one before the next.

- **Register and login, role middleware.** Tested a duplicate email (409) and checked that the password is stored as a hash.
- **Instructor seed, courses, publish rule, state machine.** Tested: publishing an empty course returns an error with a message, and a learner token gets 403 on course creation.
- **Lessons (add, edit, reorder, delete) and course detail.** Tested that a course with two lessons publishes and the lessons come back in order.
- **Enrollment, learner progress states, course list with search, filters, sorting and pagination.** Tested: enrolling twice gives 409, one finished lesson gives IN_PROGRESS, and the last lesson gives COMPLETED.
- **Bulk enrolment, CSV export, activity log and comments.**
  - **Wrong output:** the AI put `router.use(requireRole("INSTRUCTOR"))` on a router mounted at `/api`. My test showed a learner getting "Only instructors can do this" when posting a comment and reading the activity log. A router-wide check also catches routes that live in later routers. **Fix:** role checks on each route (decisions.md, number 8).
- **Inactivity alerts and dashboard.** I tested the alert rule by moving dates in the database by hand: the alert appears at 20 days, disappears on dismiss, reappears when I set the dismissal older than the last progress, and a learner gets 403.
  - **Wrong expectation:** the AI told me `completionsThisMonth` would be 1. It was 0, because my test completion happened on 30 November and the month had changed. The code was right and the expectation was wrong. The weekly chart showed the same completion in the correct week.
- **Demo seed data.** Ran it, then checked that the dashboard numbers matched (8 learners, 5 published courses, alerts badge 5).
- [CHECK: I asked for a PowerShell login helper script (`dev-login.ps1`) because I kept losing my test tokens in new terminals. Keep this line only if it is true.]

## 5. Frontend

- Asked for the next piece each time (*"courses"*, *"alerts"*). Scaffolded Vite and Tailwind, then built login and layout, dashboard and learner home, courses list and course detail, and the alerts page.
- **Instruction mix-up:** the AI told me to answer "No" to the Vite prompts. I answered "n" to npm's own "Ok to proceed?" question, which cancelled the install. That one needed "y". Also, `--template` was swallowed by PowerShell, so I chose the template inside the installer.
- Asked what to pick for the installer prompts (*"which linter to use?"*, *"add vite devtools??"*). I chose ESLint and no devtools.
- I checked each page in the browser as the instructor and as a learner, including that a learner cannot open a draft course by its URL.

## 6. Deployment

- Asked how to deploy. Got steps for Render (backend), Vercel (frontend) and a CORS setting.
- **Build failure:** the Render log showed `npx prisma generateyarn`. The build command field already contained the text `yarn`, and my command was typed after it. The instructions had not said to clear the box first. I deleted the old text, pasted the exact command, and redeployed.
- Asked where the Environment tab was (*"Where is it? bro"*), because my window was too small to show the sidebar. Asked whether `/login` belongs in `FRONTEND_URL`. It does not, only the origin does.
- Tested the live site as both roles, including refreshing a course page.

## 7. Documentation

- Asked for drafts of decisions.md and this file based on the history of this chat, then edited them. [CHECK: say honestly what you changed or corrected yourself.]

## What I would do differently

- Read the full error before changing several things at once. The database setup took the longest because I tried fix after fix in a row.
- Ask for the role check and its test together, so a mistake like decision 8 is caught in the same step.