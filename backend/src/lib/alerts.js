const prisma = require("../db");

const INACTIVITY_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

function cutoffDate() {
  return new Date(Date.now() - INACTIVITY_DAYS * DAY_MS);
}

const alertInclude = {
  user: { select: { id: true, name: true, email: true } },
  course: { select: { id: true, title: true, status: true } },
  dismissals: { orderBy: { dismissedAt: "desc" }, take: 1 },
};

// An alert is active when the learner is IN_PROGRESS, quiet for more than 14 days,
// and has NOT been dismissed since their last progress.
// After a dismissal, new progress moves lastProgressAt past dismissedAt, so a later
// quiet period of 14 days brings the alert back.
function isActive(e, cutoff = cutoffDate()) {
  return (
    e.status === "IN_PROGRESS" &&
    e.lastProgressAt &&
    e.lastProgressAt < cutoff &&
    e.course.status === "PUBLISHED" &&
    (e.dismissals.length === 0 || e.lastProgressAt > e.dismissals[0].dismissedAt)
  );
}

async function activeAlerts() {
  const cutoff = cutoffDate();
  const candidates = await prisma.enrollment.findMany({
    where: {
      status: "IN_PROGRESS",
      lastProgressAt: { lt: cutoff },
      course: { status: "PUBLISHED" },
    },
    include: alertInclude,
    orderBy: { lastProgressAt: "asc" },
  });
  return candidates.filter((e) => isActive(e, cutoff));
}

module.exports = { activeAlerts, isActive, alertInclude, DAY_MS };