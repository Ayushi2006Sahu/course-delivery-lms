# Architecture

## The moving pieces

```mermaid
flowchart LR
  B["Browser<br/>React app (Vercel)"] -- "HTTPS, JSON<br/>Authorization: Bearer token" --> A["API server<br/>Node + Express (Render)"]
  A -- "Prisma + pg adapter<br/>SQL over TLS" --> D[("PostgreSQL<br/>Supabase")]
```

| Piece | What it is | Where it runs |
|---|---|---|
| Frontend | React 19 single-page app built with Vite, styled with Tailwind, routed with React Router. Static files only. | Vercel (free tier) |
| API | Node.js and Express 5, plain JavaScript, started with `tsx`. Zod validates input, bcrypt hashes passwords, JSON Web Tokens identify the user. | Render (free web service, Node 22) |
| Database | PostgreSQL with enums, constraints and one trigger. Prisma is the query client (with the `pg` driver adapter). | Supabase (free tier, Tokyo region, reached through the session pooler on port 5432) |

**How they talk**

- The browser only ever talks to the API, never to the database. The database password exists only on the API server.
- Every request is JSON over HTTPS. After login the browser stores a token and sends it as `Authorization: Bearer <token>`. The CSV export is fetched with the same header and saved as a file by the browser.
- The API address is set in the frontend through `VITE_API_URL`. The API only accepts browser requests from the frontend's address, set through `FRONTEND_URL` (CORS).
- Configuration lives in environment variables: `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL` and `NODE_VERSION` on Render, `VITE_API_URL` on Vercel. Nothing secret is in the repository.
- All permissions are enforced on the API. The frontend hides menu items by role, but that is only convenience.

## Code layout

```
backend/
  src/server.js            app setup, route mounting, one central error handler
  src/db.js                the single Prisma client
  src/middleware/auth.js   requireAuth (checks the token), requireRole
  src/routes/              auth, courses, lessons, enrollments, bulk, activity, alerts, dashboard
  src/lib/                 errors, courseStates, progressStates, alerts (the 14-day rule)
  prisma/                  schema.prisma, init.sql, seed.js
frontend/
  src/api.js               the one place that calls the API and attaches the token
  src/auth.jsx             login state
  src/pages/               Login, Home, Courses, CourseDetail, Alerts
  src/components/          Layout, LessonList, EnrollmentPanel, ActivityLog, CourseForm, StatusBadge
```

The rules that matter live in small, separate files: allowed course moves (`courseStates.js`), allowed progress moves (`progressStates.js`) and the inactivity rule (`alerts.js`). Several routes and the dashboard share them.

## One request from end to end: a learner marks a lesson complete

1. **Click.** On the course page, the learner presses "Mark complete" in `LessonList.jsx`. It calls `api("/enrollments/:id/lessons/:lessonId/complete", { method: "POST" })`.
2. **Browser to server.** `api.js` reads the token from `localStorage`, adds the `Authorization` header and sends the request to the Render URL. Because the request carries a custom header, the browser first sends a CORS preflight, and the `cors` middleware answers it only for the Vercel address.
3. **Parse.** Express reads the JSON body and finds the route in `routes/enrollments.js`.
4. **Who is this?** `requireAuth` verifies the token's signature and expiry and puts `{ id, role }` on the request. A missing or bad token gets 401, and the frontend sends the user back to the login page.
5. **Allowed?** `requireRole("LEARNER")` rejects instructors with 403.
6. **Checks before writing.** The handler loads the enrollment and requires that it belongs to this user (otherwise 404, so other people's ids are not revealed), that the course is published, that the enrollment is not already completed, and that the lesson belongs to this course.
7. **One transaction.**
   - Insert a `lesson_progress` row. The unique constraint on `(enrollment_id, lesson_id)` stops a double completion.
   - If the enrollment is NOT_STARTED, move it to IN_PROGRESS through `assertProgressTransition`. It never skips a state.
   - Count finished lessons against total lessons. If all are done, move to COMPLETED and set `completed_at`.
   - Update the enrollment with `WHERE status = <the status I read>`, setting `last_progress_at`. If another request changed it in between, nothing updates and the server answers 409.
8. **Response.** `{ status, completedLessons, totalLessons }` goes back as JSON. Any thrown `HttpError` is turned into `{ "error": "message" }` with its status code by the central error handler in `server.js`. Unexpected errors become a generic 500 and are logged.
9. **Screen update.** `LessonList` shows the server's error message if there was one, otherwise it reloads the course (`GET /courses/:id`), which now returns the new completed lesson ids, so the lesson shows "Done ✓", the progress bar moves and the status badge changes.

The same pattern (token, role, checks, transaction, JSON response, reload) is used by the other write actions. Publishing, for example, also writes an `activity_logs` row in the same transaction, so the log can never claim something that did not happen.

**A second path worth knowing: the alerts badge.** After an instructor logs in, the layout asks `GET /alerts/count` once, then every 60 seconds, and again right after a dismissal. The server evaluates the 14-day rule from the database each time. No alert is stored.

## Security notes

- Passwords are stored as bcrypt hashes. Tokens expire after 7 days.
- Every request body and query string is validated with Zod. Prisma sends parameterised SQL, so there is no string-built SQL.
- Learners only receive published courses (or ones they are enrolled in) and only their own enrollments. The CSV export neutralises cells that start with `=`, `+`, `-` or `@` so spreadsheets do not run them as formulas.

## What I decided not to build

- **Nothing from the stretch list** (quizzes, certificates, discussion threads, prerequisites, video, ratings, learning paths, resources, email digest). I preferred to finish the ten required goals.
- **Background jobs and email.** Alerts are calculated when asked, so there is no scheduler and no mail service.
- **Real-time updates.** No websockets. The badge polls every minute.
- **Account features:** password reset, email verification, token refresh, changing a password. Rate limiting on login is also missing, so password guessing is not throttled. I would add these before real use.
- **Course ownership rules.** Any instructor can edit any course. The brief only defines two roles, so I did not add per-course ownership. I record who created each course.
- **Un-enrolling a learner**, and deleting a course. Archiving is the removal mechanism, which keeps history.
- **Forcing lessons to be done in order.** Learners may finish lessons in any order.
- **Automated tests.** I tested by hand against the running API and the deployed site, and the order of tests is recorded in ai-prompts.md. This is the biggest gap in the project.
- **A separate build step for the API.** It runs through `tsx` (decisions.md number 14).
- **Heavy front-end design and libraries** (chart library, UI kit). Plain Tailwind and simple bars.