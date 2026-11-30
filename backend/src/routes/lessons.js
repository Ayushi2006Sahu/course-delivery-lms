const express = require("express");
const { z } = require("zod");
const prisma = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { HttpError } = require("../lib/errors");

const router = express.Router({ mergeParams: true });
router.use(requireAuth, requireRole("INSTRUCTOR"));

const lessonSchema = z.object({
  title: z.string().trim().min(1),
  content: z.string().trim().min(1),
});
const reorderSchema = z.object({
  lessonIds: z.array(z.number().int()).min(1),
});

async function getEditableCourse(req) {
  const courseId = Number(req.params.courseId);
  if (!Number.isInteger(courseId)) throw new HttpError(400, "Invalid course id");
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new HttpError(404, "Course not found");
  if (course.status === "ARCHIVED") {
    throw new HttpError(409, "Restore the course before changing its lessons");
  }
  return course;
}

async function getLesson(courseId, lessonIdParam) {
  const lessonId = Number(lessonIdParam);
  if (!Number.isInteger(lessonId)) throw new HttpError(400, "Invalid lesson id");
  const lesson = await prisma.lesson.findFirst({ where: { id: lessonId, courseId } });
  if (!lesson) throw new HttpError(404, "Lesson not found in this course");
  return lesson;
}

// Add lesson at the end
router.post("/", async (req, res) => {
  const course = await getEditableCourse(req);
  const parsed = lessonSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message);

  const lesson = await prisma.$transaction(async (tx) => {
    const { _max } = await tx.lesson.aggregate({
      where: { courseId: course.id },
      _max: { position: true },
    });
    const l = await tx.lesson.create({
      data: { ...parsed.data, courseId: course.id, position: (_max.position || 0) + 1 },
    });
    await tx.activityLog.create({
      data: {
        courseId: course.id,
        actorId: req.user.id,
        action: "LESSON_ADDED",
        details: { lessonId: l.id, title: l.title },
      },
    });
    return l;
  });
  res.status(201).json(lesson);
});

// Reorder: send ALL lesson ids in the new order. Defined before "/:lessonId".
router.put("/reorder", async (req, res) => {
  const course = await getEditableCourse(req);
  const parsed = reorderSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "lessonIds must be a list of lesson ids");

  const ids = parsed.data.lessonIds;
  const existing = await prisma.lesson.findMany({ where: { courseId: course.id } });
  const sameSet =
    ids.length === existing.length &&
    new Set(ids).size === ids.length &&
    existing.every((l) => ids.includes(l.id));
  if (!sameSet) {
    throw new HttpError(400, "lessonIds must contain every lesson of this course exactly once");
  }

  await prisma.$transaction(async (tx) => {
    for (let i = 0; i < ids.length; i++) {
      await tx.lesson.update({ where: { id: ids[i] }, data: { position: i + 1 } });
    }
    await tx.activityLog.create({
      data: {
        courseId: course.id,
        actorId: req.user.id,
        action: "LESSONS_REORDERED",
        details: { order: ids },
      },
    });
  });

  const lessons = await prisma.lesson.findMany({
    where: { courseId: course.id },
    orderBy: { position: "asc" },
  });
  res.json(lessons);
});

// Edit lesson
router.patch("/:lessonId", async (req, res) => {
  const course = await getEditableCourse(req);
  const lesson = await getLesson(course.id, req.params.lessonId);
  const parsed = lessonSchema.partial().safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message);

  const updated = await prisma.$transaction(async (tx) => {
    const l = await tx.lesson.update({ where: { id: lesson.id }, data: parsed.data });
    await tx.activityLog.create({
      data: {
        courseId: course.id,
        actorId: req.user.id,
        action: "LESSON_EDITED",
        details: { lessonId: lesson.id, title: l.title },
      },
    });
    return l;
  });
  res.json(updated);
});

// Remove lesson, then close the gap in positions
router.delete("/:lessonId", async (req, res) => {
  const course = await getEditableCourse(req);
  const lesson = await getLesson(course.id, req.params.lessonId);

  if (course.status === "PUBLISHED") {
    const count = await prisma.lesson.count({ where: { courseId: course.id } });
    if (count === 1) {
      throw new HttpError(400, "A published course must keep at least one lesson. Archive it instead.");
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.lessonProgress.deleteMany({ where: { lessonId: lesson.id } });
    await tx.lesson.delete({ where: { id: lesson.id } });

    const remaining = await tx.lesson.findMany({
      where: { courseId: course.id },
      orderBy: { position: "asc" },
    });
    for (let i = 0; i < remaining.length; i++) {
      await tx.lesson.update({ where: { id: remaining[i].id }, data: { position: i + 1 } });
    }
    await tx.activityLog.create({
      data: {
        courseId: course.id,
        actorId: req.user.id,
        action: "LESSON_REMOVED",
        details: { lessonId: lesson.id, title: lesson.title },
      },
    });
  });
  res.status(204).end();
});

module.exports = router;