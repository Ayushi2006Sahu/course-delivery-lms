const express = require("express");
const { z } = require("zod");
const prisma = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { assertTransition } = require("../lib/courseStates");
const { HttpError } = require("../lib/errors");

const router = express.Router();
router.use(requireAuth);

const createSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  category: z.string().trim().min(1),
});
const updateSchema = createSchema.partial();
const listSchema = z.object({
  q: z.string().trim().optional(),
  category: z.string().trim().optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
  instructor: z.coerce.number().int().optional(),
  sort: z.enum(["title", "createdAt", "enrollments"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

function parseId(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw new HttpError(400, "Invalid course id");
  return id;
}

router.post("/", requireRole("INSTRUCTOR"), async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message);

  const course = await prisma.$transaction(async (tx) => {
    const c = await tx.course.create({
      data: { ...parsed.data, createdById: req.user.id },
    });
    await tx.activityLog.create({
      data: { courseId: c.id, actorId: req.user.id, action: "CREATED", details: parsed.data },
    });
    return c;
  });
  res.status(201).json(course);
});

router.patch("/:id", requireRole("INSTRUCTOR"), async (req, res) => {
  const id = parseId(req);
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message);

  const existing = await prisma.course.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, "Course not found");

  const changes = {};
  for (const [key, value] of Object.entries(parsed.data)) {
    if (existing[key] !== value) changes[key] = { from: existing[key], to: value };
  }
  if (Object.keys(changes).length === 0) return res.json(existing);

  const updated = await prisma.$transaction(async (tx) => {
    const c = await tx.course.update({ where: { id }, data: parsed.data });
    await tx.activityLog.create({
      data: { courseId: id, actorId: req.user.id, action: "EDITED", details: { changes } },
    });
    return c;
  });
  res.json(updated);
});

async function changeStatus(req, res, to, action) {
  const id = parseId(req);
  const course = await prisma.course.findUnique({ where: { id } });
  if (!course) throw new HttpError(404, "Course not found");

  assertTransition(course.status, to);

  if (to === "PUBLISHED") {
    const lessonCount = await prisma.lesson.count({ where: { courseId: id } });
    if (lessonCount === 0) {
      throw new HttpError(400, "Cannot publish a course with no lessons. Add at least one lesson first.");
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.course.updateMany({
      where: { id, status: course.status },
      data: { status: to },
    });
    if (result.count === 0) {
      throw new HttpError(409, "Course status changed meanwhile. Please refresh and try again.");
    }
    await tx.activityLog.create({
      data: { courseId: id, actorId: req.user.id, action, details: { from: course.status, to } },
    });
    return tx.course.findUnique({ where: { id } });
  });
  res.json(updated);
}

router.post("/:id/publish", requireRole("INSTRUCTOR"), (req, res) =>
  changeStatus(req, res, "PUBLISHED", "PUBLISHED"));
router.post("/:id/archive", requireRole("INSTRUCTOR"), (req, res) =>
  changeStatus(req, res, "ARCHIVED", "ARCHIVED"));
router.post("/:id/restore", requireRole("INSTRUCTOR"), (req, res) =>
  changeStatus(req, res, "PUBLISHED", "RESTORED"));
router.get("/", async (req, res) => {
  const parsed = listSchema.safeParse(req.query);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message);
  const { q, category, status, instructor, sort, order, page, pageSize } = parsed.data;
  const isLearner = req.user.role === "LEARNER";

  const where = {};
  if (isLearner) where.status = "PUBLISHED"; // learners never see drafts or archives
  else if (status) where.status = status;
  if (category) where.category = { equals: category, mode: "insensitive" };
  if (instructor) where.createdById = instructor;
  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
    ];
  }

  const primarySort =
    sort === "enrollments" ? { enrollments: { _count: order } } : { [sort]: order };

  const [total, courses] = await prisma.$transaction([
    prisma.course.count({ where }),
    prisma.course.findMany({
      where,
      orderBy: [primarySort, { id: "asc" }], // id keeps page order stable
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        createdBy: { select: { id: true, name: true } },
        _count: { select: { enrollments: true, lessons: true } },
        ...(isLearner && {
          enrollments: { where: { userId: req.user.id }, select: { status: true } },
        }),
      },
    }),
  ]);

  const items = courses.map(({ enrollments, _count, ...c }) => ({
    ...c,
    enrollmentCount: _count.enrollments,
    lessonCount: _count.lessons,
    ...(isLearner && { myProgress: enrollments?.[0]?.status ?? null }),
  }));

  res.json({ items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) });
});

// Categories and instructors for the filter dropdowns (only what this viewer can see)
router.get("/filters", async (req, res) => {
  const where = req.user.role === "LEARNER" ? { status: "PUBLISHED" } : {};
  const courses = await prisma.course.findMany({
    where,
    select: { category: true, createdBy: { select: { id: true, name: true } } },
  });
  const categories = [...new Set(courses.map((c) => c.category))].sort();
  const instructors = [...new Map(courses.map((c) => [c.createdBy.id, c.createdBy])).values()]
    .sort((a, b) => a.name.localeCompare(b.name));
  res.json({ categories, instructors });
});

router.get("/:id", async (req, res) => {
  const id = parseId(req);
  const found = await prisma.course.findUnique({
    where: { id },
    include: {
      lessons: { orderBy: { position: "asc" } },
      createdBy: { select: { id: true, name: true } },
      _count: { select: { enrollments: true } },
    },
  });
  if (!found) throw new HttpError(404, "Course not found");

  const { _count, ...course } = found;
  course.enrollmentCount = _count.enrollments;

  if (req.user.role === "LEARNER") {
    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: req.user.id, courseId: id } },
      include: { progress: { select: { lessonId: true } } },
    });
    // learners see published courses, or any course they are already enrolled in
    if (course.status !== "PUBLISHED" && !enrollment) {
      throw new HttpError(404, "Course not found");
    }
    course.myEnrollment = enrollment
      ? {
          id: enrollment.id,
          status: enrollment.status,
          completedLessonIds: enrollment.progress.map((p) => p.lessonId),
        }
      : null;
  }
  res.json(course);
});

module.exports = router;