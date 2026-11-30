const express = require("express");
const { z } = require("zod");
const prisma = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { assertProgressTransition } = require("../lib/progressStates");
const { HttpError } = require("../lib/errors");

const router = express.Router();

function toId(value, label) {
  const n = Number(value);
  if (!Number.isInteger(n)) throw new HttpError(400, `Invalid ${label}`);
  return n;
}

async function enrol(userId, courseId) {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new HttpError(404, "Course not found");
  if (course.status !== "PUBLISHED") {
    throw new HttpError(409, "Only published courses accept enrollments");
  }
  const existing = await prisma.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
  });
  if (existing) throw new HttpError(409, "Already enrolled in this course");

  try {
    return await prisma.enrollment.create({ data: { userId, courseId } });
  } catch (e) {
    // two requests at the same time: the DB unique constraint is the final guard
    if (e.code === "P2002") throw new HttpError(409, "Already enrolled in this course");
    throw e;
  }
}

// Learner enrols themselves
router.post("/courses/:courseId/enroll", requireAuth, requireRole("LEARNER"), async (req, res) => {
  const enrollment = await enrol(req.user.id, toId(req.params.courseId, "course id"));
  res.status(201).json(enrollment);
});

// Instructor enrols a learner by email
router.post("/courses/:courseId/enrollments", requireAuth, requireRole("INSTRUCTOR"), async (req, res) => {
  const parsed = z.object({ email: z.email() }).safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "A valid email is required");

  const learner = await prisma.user.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
  });
  if (!learner || learner.role !== "LEARNER") {
    throw new HttpError(404, "No learner found with that email");
  }
  const enrollment = await enrol(learner.id, toId(req.params.courseId, "course id"));
  res.status(201).json(enrollment);
});

// Instructor: everyone enrolled in a course, with progress
router.get("/courses/:courseId/enrollments", requireAuth, requireRole("INSTRUCTOR"), async (req, res) => {
  const courseId = toId(req.params.courseId, "course id");
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new HttpError(404, "Course not found");

  const totalLessons = await prisma.lesson.count({ where: { courseId } });
  const rows = await prisma.enrollment.findMany({
    where: { courseId },
    include: {
      user: { select: { id: true, name: true, email: true } },
      _count: { select: { progress: true } },
    },
    orderBy: { enrolledAt: "asc" },
  });

  res.json(
    rows.map((r) => ({
      enrollmentId: r.id,
      learner: r.user,
      status: r.status,
      completedLessons: r._count.progress,
      totalLessons,
      enrolledAt: r.enrolledAt,
      lastProgressAt: r.lastProgressAt,
      completedAt: r.completedAt,
    }))
  );
});

// Learner: one list of all my courses with progress (archived ones too, history is kept)
router.get("/me/enrollments", requireAuth, requireRole("LEARNER"), async (req, res) => {
  const rows = await prisma.enrollment.findMany({
    where: { userId: req.user.id },
    include: {
      course: {
        select: {
          id: true, title: true, category: true, status: true,
          _count: { select: { lessons: true } },
        },
      },
      _count: { select: { progress: true } },
    },
    orderBy: { enrolledAt: "desc" },
  });

  res.json(
    rows.map((r) => ({
      enrollmentId: r.id,
      course: {
        id: r.course.id,
        title: r.course.title,
        category: r.course.category,
        status: r.course.status,
      },
      status: r.status,
      completedLessons: r._count.progress,
      totalLessons: r.course._count.lessons,
      enrolledAt: r.enrolledAt,
      lastProgressAt: r.lastProgressAt,
      completedAt: r.completedAt,
    }))
  );
});

// Learner marks one lesson complete. Progress state is derived on the server.
router.post("/enrollments/:id/lessons/:lessonId/complete", requireAuth, requireRole("LEARNER"), async (req, res) => {
  const id = toId(req.params.id, "enrollment id");
  const lessonId = toId(req.params.lessonId, "lesson id");

  const enrollment = await prisma.enrollment.findUnique({
    where: { id },
    include: { course: true },
  });
  if (!enrollment || enrollment.userId !== req.user.id) {
    throw new HttpError(404, "Enrollment not found");
  }
  if (enrollment.course.status !== "PUBLISHED") {
    throw new HttpError(409, "This course is not open for progress right now");
  }
  if (enrollment.status === "COMPLETED") {
    throw new HttpError(409, "You have already completed this course");
  }
  const lesson = await prisma.lesson.findFirst({
    where: { id: lessonId, courseId: enrollment.courseId },
  });
  if (!lesson) throw new HttpError(404, "Lesson not found in this course");

  const result = await prisma.$transaction(async (tx) => {
    const already = await tx.lessonProgress.findUnique({
      where: { enrollmentId_lessonId: { enrollmentId: id, lessonId } },
    });
    if (already) throw new HttpError(409, "Lesson already completed");

    await tx.lessonProgress.create({ data: { enrollmentId: id, lessonId } });

    const now = new Date();
    let status = enrollment.status;

    // Never skip a state: NOT_STARTED must pass through IN_PROGRESS first
    if (status === "NOT_STARTED") {
      assertProgressTransition(status, "IN_PROGRESS");
      status = "IN_PROGRESS";
    }

    const done = await tx.lessonProgress.count({ where: { enrollmentId: id } });
    const total = await tx.lesson.count({ where: { courseId: enrollment.courseId } });

    const data = { status, lastProgressAt: now };
    if (done >= total) {
      assertProgressTransition(status, "COMPLETED");
      data.status = "COMPLETED";
      data.completedAt = now;
    }

    const updated = await tx.enrollment.updateMany({
      where: { id, status: enrollment.status },
      data,
    });
    if (updated.count === 0) {
      throw new HttpError(409, "Progress changed meanwhile. Please retry.");
    }
    return { status: data.status, completedLessons: done, totalLessons: total };
  });

  res.json(result);
});

module.exports = router;