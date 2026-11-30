const express = require("express");
const { z } = require("zod");
const prisma = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { HttpError } = require("../lib/errors");

const router = express.Router();
// router.use(requireAuth, requireRole("INSTRUCTOR"));

const bulkSchema = z.object({
  emails: z.union([z.string(), z.array(z.string())]),
});

function toCourseId(value) {
  const n = Number(value);
  if (!Number.isInteger(n)) throw new HttpError(400, "Invalid course id");
  return n;
}

// "a@x.com, b@x.com\nc@x.com" -> ["a@x.com", "b@x.com", "c@x.com"] (lowercased, no duplicates)
function parseEmails(input) {
  const raw = Array.isArray(input) ? input.join("\n") : input;
  const list = raw
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(list)];
}

router.post("/courses/:courseId/bulk-enroll", requireAuth, requireRole("INSTRUCTOR"), async (req, res) => {
  const courseId = toCourseId(req.params.courseId);
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new HttpError(404, "Course not found");
  if (course.status !== "PUBLISHED") {
    throw new HttpError(409, "Only published courses accept enrollments");
  }

  const parsed = bulkSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "Send the email addresses as text or a list");
  const emails = parseEmails(parsed.data.emails);
  if (emails.length === 0) throw new HttpError(400, "Paste at least one email address");
  if (emails.length > 500) throw new HttpError(400, "At most 500 addresses at a time");

  // Only learners can be enrolled; any other address counts as unknown
  const learners = await prisma.user.findMany({
    where: { email: { in: emails }, role: "LEARNER" },
  });
  const byEmail = new Map(learners.map((u) => [u.email, u]));
  const existing = await prisma.enrollment.findMany({
    where: { courseId, userId: { in: learners.map((u) => u.id) } },
    select: { userId: true },
  });
  const alreadySet = new Set(existing.map((e) => e.userId));

  const results = [];
  for (const email of emails) {
    const user = byEmail.get(email);
    if (!user) {
      results.push({ email, result: "UNKNOWN_ADDRESS" });
    } else if (alreadySet.has(user.id)) {
      results.push({ email, result: "ALREADY_ENROLLED" });
    } else {
      try {
        await prisma.enrollment.create({ data: { userId: user.id, courseId } });
        results.push({ email, result: "NEWLY_ENROLLED" });
      } catch (e) {
        if (e.code !== "P2002") throw e; // unique constraint = enrolled by someone else a moment ago
        results.push({ email, result: "ALREADY_ENROLLED" });
      }
    }
  }

  const summary = {
    total: results.length,
    newlyEnrolled: results.filter((r) => r.result === "NEWLY_ENROLLED").length,
    alreadyEnrolled: results.filter((r) => r.result === "ALREADY_ENROLLED").length,
    unknownAddress: results.filter((r) => r.result === "UNKNOWN_ADDRESS").length,
  };

  await prisma.activityLog.create({
    data: { courseId, actorId: req.user.id, action: "BULK_ENROLLED", details: summary },
  });

  res.json({ summary, results });
});

// CSV cell: quote it, and neutralise spreadsheet formulas (=, +, -, @ at the start)
function csvCell(value) {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

router.get("/courses/:courseId/export.csv", requireAuth, requireRole("INSTRUCTOR"), async (req, res) => {
  const courseId = toCourseId(req.params.courseId);
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new HttpError(404, "Course not found");

  const totalLessons = await prisma.lesson.count({ where: { courseId } });
  const rows = await prisma.enrollment.findMany({
    where: { courseId },
    include: {
      user: { select: { name: true, email: true } },
      _count: { select: { progress: true } },
    },
    orderBy: { enrolledAt: "asc" },
  });

  const header = [
    "Name", "Email", "Progress", "Completed lessons", "Total lessons",
    "Enrolled at", "Last progress at", "Completed at",
  ];
  const lines = [header.map(csvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.user.name, r.user.email, r.status, r._count.progress, totalLessons,
        r.enrolledAt.toISOString(),
        r.lastProgressAt ? r.lastProgressAt.toISOString() : "",
        r.completedAt ? r.completedAt.toISOString() : "",
      ].map(csvCell).join(",")
    );
  }

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="course-${courseId}-progress.csv"`);
  res.send("\uFEFF" + lines.join("\r\n")); // BOM so Excel reads UTF-8 names correctly
});

module.exports = router;