const express = require("express");
const { z } = require("zod");
const prisma = require("../db");
const { requireAuth } = require("../middleware/auth");
const { HttpError } = require("../lib/errors");

const router = express.Router();
router.use(requireAuth);

function toCourseId(value) {
  const n = Number(value);
  if (!Number.isInteger(n)) throw new HttpError(400, "Invalid course id");
  return n;
}

// Instructors: any course. Learners: only courses they are enrolled in.
async function assertAccess(user, courseId) {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new HttpError(404, "Course not found");
  if (user.role === "INSTRUCTOR") return course;
  const enrolled = await prisma.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId } },
  });
  if (!enrolled) throw new HttpError(404, "Course not found");
  return course;
}

const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

// Instructor sees the full log. Learner sees only the comments.
router.get("/courses/:courseId/activity", async (req, res) => {
  const courseId = toCourseId(req.params.courseId);
  await assertAccess(req.user, courseId);
  const { page, pageSize } = pageSchema.parse(req.query);

  const where = { courseId };
  if (req.user.role === "LEARNER") where.action = "COMMENT";

  const [total, items] = await prisma.$transaction([
    prisma.activityLog.count({ where }),
    prisma.activityLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { actor: { select: { id: true, name: true, role: true } } },
    }),
  ]);
  res.json({ items, total, page, pageSize });
});

// Comments are log entries (action = COMMENT). There is no edit or delete route at all.
router.post("/courses/:courseId/comments", async (req, res) => {
  const courseId = toCourseId(req.params.courseId);
  await assertAccess(req.user, courseId);
  const parsed = z.object({ text: z.string().trim().min(1).max(1000) }).safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "Comment must be 1 to 1000 characters");

  const entry = await prisma.activityLog.create({
    data: {
      courseId,
      actorId: req.user.id,
      action: "COMMENT",
      details: { text: parsed.data.text },
    },
  });
  res.status(201).json(entry);
});

module.exports = router;