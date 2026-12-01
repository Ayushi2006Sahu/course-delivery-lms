const express = require("express");
const prisma = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { activeAlerts, isActive, alertInclude, DAY_MS } = require("../lib/alerts");
const { HttpError } = require("../lib/errors");

const router = express.Router();

router.get("/alerts", requireAuth, requireRole("INSTRUCTOR"), async (req, res) => {
  const alerts = await activeAlerts();
  res.json(
    alerts.map((e) => ({
      enrollmentId: e.id,
      learner: e.user,
      course: { id: e.course.id, title: e.course.title },
      lastProgressAt: e.lastProgressAt,
      daysInactive: Math.floor((Date.now() - e.lastProgressAt.getTime()) / DAY_MS),
    }))
  );
});

// Count for the badge in the navigation
router.get("/alerts/count", requireAuth, requireRole("INSTRUCTOR"), async (req, res) => {
  const alerts = await activeAlerts();
  res.json({ count: alerts.length });
});

router.post("/alerts/:enrollmentId/dismiss", requireAuth, requireRole("INSTRUCTOR"), async (req, res) => {
  const id = Number(req.params.enrollmentId);
  if (!Number.isInteger(id)) throw new HttpError(400, "Invalid enrollment id");

  const enrollment = await prisma.enrollment.findUnique({ where: { id }, include: alertInclude });
  if (!enrollment || !isActive(enrollment)) {
    throw new HttpError(404, "No active alert for this learner and course");
  }

  await prisma.$transaction(async (tx) => {
    await tx.alertDismissal.create({
      data: { enrollmentId: id, dismissedBy: req.user.id },
    });
    await tx.activityLog.create({
      data: {
        courseId: enrollment.courseId,
        actorId: req.user.id,
        action: "ALERT_DISMISSED",
        details: { learnerId: enrollment.userId, learnerEmail: enrollment.user.email },
      },
    });
  });
  res.json({ dismissed: true });
});

module.exports = router;