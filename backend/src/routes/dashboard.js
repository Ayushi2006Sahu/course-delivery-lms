const express = require("express");
const prisma = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { activeAlerts, DAY_MS } = require("../lib/alerts");

const router = express.Router();

router.get("/dashboard", requireAuth, requireRole("INSTRUCTOR"), async (req, res) => {
  const now = new Date();
  // All dates are UTC. Weeks start on Monday.
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const daysSinceMonday = (now.getUTCDay() + 6) % 7;
  const thisWeek = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday)
  );
  const firstWeek = new Date(thisWeek.getTime() - 7 * 7 * DAY_MS); // 8 weeks including this one

  const [
    totalLearners, publishedCourses, completionsThisMonth,
    inProgressLearners, byStatus, byCourseStatus, courses, completed, alerts,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "LEARNER" } }),
    prisma.course.count({ where: { status: "PUBLISHED" } }),
    prisma.enrollment.count({ where: { status: "COMPLETED", completedAt: { gte: monthStart } } }),
    prisma.enrollment.groupBy({ by: ["userId"], where: { status: "IN_PROGRESS" } }),
    prisma.enrollment.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.enrollment.groupBy({ by: ["courseId", "status"], _count: { _all: true } }),
    prisma.course.findMany({ select: { id: true, title: true, status: true }, orderBy: { title: "asc" } }),
    prisma.enrollment.findMany({
      where: { completedAt: { gte: firstWeek } },
      select: { completedAt: true },
    }),
    activeAlerts(),
  ]);

  const emptyCounts = () => ({ NOT_STARTED: 0, IN_PROGRESS: 0, COMPLETED: 0 });

  const progressStates = emptyCounts();
  for (const g of byStatus) progressStates[g.status] = g._count._all;

  const perCourse = new Map(courses.map((c) => [c.id, { ...c, counts: emptyCounts() }]));
  for (const g of byCourseStatus) perCourse.get(g.courseId).counts[g.status] = g._count._all;
  const enrollmentsByCourse = [...perCourse.values()].map((c) => ({
    courseId: c.id,
    title: c.title,
    courseStatus: c.status,
    total: c.counts.NOT_STARTED + c.counts.IN_PROGRESS + c.counts.COMPLETED,
    ...c.counts,
  }));

  const completionsByWeek = [];
  for (let i = 0; i < 8; i++) {
    const start = new Date(firstWeek.getTime() + i * 7 * DAY_MS);
    const end = new Date(start.getTime() + 7 * DAY_MS);
    completionsByWeek.push({
      weekStart: start.toISOString().slice(0, 10),
      completions: completed.filter((c) => c.completedAt >= start && c.completedAt < end).length,
    });
  }

  res.json({
    headline: {
      totalLearners,
      publishedCourses,
      completionsThisMonth,
      learnersInProgress: inProgressLearners.length,
      inactivityAlerts: alerts.length,
    },
    progressStates,
    enrollmentsByCourse,
    completionsByWeek,
  });
});

module.exports = router;