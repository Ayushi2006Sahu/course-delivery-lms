function short(value) {
  const s = String(value);
  return s.length > 40 ? s.slice(0, 40) + "…" : s;
}

// Turns one activity-log row into a readable sentence
export function describeActivity(entry) {
  const d = entry.details || {};
  switch (entry.action) {
    case "CREATED":
      return "created the course";
    case "EDITED":
      return (
        "edited the course: " +
        Object.entries(d.changes || {})
          .map(([field, c]) => `${field} "${short(c.from)}" → "${short(c.to)}"`)
          .join(", ")
      );
    case "PUBLISHED":
      return "published the course";
    case "ARCHIVED":
      return "archived the course";
    case "RESTORED":
      return "restored the course (published again)";
    case "LESSON_ADDED":
      return `added the lesson "${d.title}"`;
    case "LESSON_EDITED":
      return `edited the lesson "${d.title}"`;
    case "LESSON_REMOVED":
      return `removed the lesson "${d.title}"`;
    case "LESSONS_REORDERED":
      return "changed the order of the lessons";
    case "BULK_ENROLLED":
      return `bulk enrolled learners: ${d.newlyEnrolled} new, ${d.alreadyEnrolled} already enrolled, ${d.unknownAddress} unknown`;
    case "ALERT_DISMISSED":
      return `dismissed the inactivity alert for ${d.learnerEmail}`;
    case "COMMENT":
      return d.text;
    default:
      return entry.action;
  }
}