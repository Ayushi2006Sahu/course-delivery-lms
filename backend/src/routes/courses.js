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

router.get("/:id", async (req, res) => {
  const id = parseId(req);
  const course = await prisma.course.findUnique({
    where: { id },
    include: { lessons: { orderBy: { position: "asc" } } },
  });
  if (!course || (req.user.role === "LEARNER" && course.status !== "PUBLISHED")) {
    throw new HttpError(404, "Course not found");
  }
  res.json(course);
});

module.exports = router;