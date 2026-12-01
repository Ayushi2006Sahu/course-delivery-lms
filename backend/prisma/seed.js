const bcrypt = require("bcryptjs");
const prisma = require("../src/db");

const DAY = 24 * 60 * 60 * 1000;
const ago = (days) => new Date(Date.now() - days * DAY);

async function makeUser(name, email, role, password) {
  const passwordHash = await bcrypt.hash(password, 10);
  return prisma.user.upsert({
    where: { email },
    update: {},
    create: { name, email, passwordHash, role },
  });
}

function log(courseId, actorId, action, details, daysAgo) {
  return prisma.activityLog.create({
    data: { courseId, actorId, action, details, createdAt: ago(daysAgo) },
  });
}

async function makeCourse(owner, c) {
  const found = await prisma.course.findFirst({ where: { title: c.title } });
  if (found) return found;

  const course = await prisma.course.create({
    data: {
      title: c.title,
      description: c.description,
      category: c.category,
      status: c.status,
      createdById: owner.id,
      createdAt: ago(c.age),
    },
  });
  for (let i = 0; i < c.lessons.length; i++) {
    await prisma.lesson.create({
      data: {
        courseId: course.id,
        title: c.lessons[i],
        content: `Read the material for "${c.lessons[i]}", then mark the lesson complete.`,
        position: i + 1,
      },
    });
  }
  await log(course.id, owner.id, "CREATED", { title: c.title, category: c.category }, c.age);
  if (c.status !== "DRAFT") {
    await log(course.id, owner.id, "PUBLISHED", { from: "DRAFT", to: "PUBLISHED" }, c.age - 1);
  }
  if (c.status === "ARCHIVED") {
    await log(course.id, owner.id, "ARCHIVED", { from: "PUBLISHED", to: "ARCHIVED" }, 10);
  }
  return course;
}

// done = how many lessons finished, lastDaysAgo = days since last progress
async function enrol(learner, course, done, lastDaysAgo) {
  const exists = await prisma.enrollment.findUnique({
    where: { userId_courseId: { userId: learner.id, courseId: course.id } },
  });
  if (exists) return;

  const lessons = await prisma.lesson.findMany({
    where: { courseId: course.id },
    orderBy: { position: "asc" },
  });
  const total = lessons.length;
  const status = done === 0 ? "NOT_STARTED" : done >= total ? "COMPLETED" : "IN_PROGRESS";
  const last = done > 0 ? ago(lastDaysAgo) : null;

  const e = await prisma.enrollment.create({
    data: {
      userId: learner.id,
      courseId: course.id,
      status,
      enrolledAt: ago((lastDaysAgo ?? 3) + 5),
      lastProgressAt: last,
      completedAt: status === "COMPLETED" ? last : null,
    },
  });
  for (let i = 0; i < Math.min(done, total); i++) {
    await prisma.lessonProgress.create({
      data: { enrollmentId: e.id, lessonId: lessons[i].id, completedAt: last },
    });
  }
}

async function main() {
  const demo = await makeUser("Demo Instructor", "instructor@example.com", "INSTRUCTOR", "Instructor123");
  const priya = await makeUser("Priya Mehta", "instructor2@example.com", "INSTRUCTOR", "Instructor123");

  const [aarav, diya, rohan, sneha, karan, meera] = await Promise.all([
    makeUser("Aarav Sharma", "aarav@example.com", "LEARNER", "Learner123"),
    makeUser("Diya Patel", "diya@example.com", "LEARNER", "Learner123"),
    makeUser("Rohan Verma", "rohan@example.com", "LEARNER", "Learner123"),
    makeUser("Sneha Iyer", "sneha@example.com", "LEARNER", "Learner123"),
    makeUser("Karan Singh", "karan@example.com", "LEARNER", "Learner123"),
    makeUser("Meera Nair", "meera@example.com", "LEARNER", "Learner123"),
  ]);

  const compliance = await prisma.course.findFirst({ where: { title: "Compliance 101" } });
  const c1 = compliance || (await makeCourse(demo, {
    title: "Compliance 101", description: "Mandatory compliance course", category: "Compliance",
    status: "PUBLISHED", age: 60, lessons: ["Intro", "Rules"],
  }));

  const c2 = await makeCourse(demo, {
    title: "Workplace Safety Basics", category: "Safety", status: "PUBLISHED", age: 55,
    description: "Fire safety, first aid and emergency exits for every employee.",
    lessons: ["Fire safety", "First aid", "Emergency exits", "Reporting incidents"],
  });
  const c3 = await makeCourse(demo, {
    title: "Data Privacy Essentials", category: "Compliance", status: "PUBLISHED", age: 50,
    description: "How we handle personal data, passwords and customer information.",
    lessons: ["What is personal data", "Handling requests", "Breach response"],
  });
  const c4 = await makeCourse(priya, {
    title: "Effective Communication", category: "Skills", status: "PUBLISHED", age: 45,
    description: "Clear emails, useful meetings and giving feedback.",
    lessons: ["Writing clear emails", "Running meetings", "Giving feedback"],
  });
  const c5 = await makeCourse(priya, {
    title: "Onboarding: Company Tour", category: "Onboarding", status: "PUBLISHED", age: 42,
    description: "Meet the teams, tools and how work gets done here.",
    lessons: ["Our teams", "Tools we use", "Your first week"],
  });
  await makeCourse(demo, {
    title: "Advanced Excel Workshop", category: "Skills", status: "DRAFT", age: 5,
    description: "Pivot tables and formulas. Still being written.",
    lessons: ["Pivot tables", "Lookup formulas"],
  });
  await makeCourse(priya, {
    title: "Legacy Tools Training 2023", category: "Onboarding", status: "ARCHIVED", age: 120,
    description: "Old tools training, kept for history.",
    lessons: ["Old intranet", "Old ticket system"],
  });

  // learner, course, lessons done, days since last progress
  const plan = [
    [aarav, c1, 2, 3], [aarav, c2, 4, 9], [aarav, c3, 3, 20],
    [diya, c1, 2, 12], [diya, c2, 4, 14], [diya, c3, 3, 0],
    [rohan, c1, 1, 16], [rohan, c2, 2, 25], [rohan, c4, 3, 33],
    [sneha, c1, 2, 5], [sneha, c3, 1, 2], [sneha, c4, 1, 18], [sneha, c5, 3, 40],
    [karan, c1, 0, null], [karan, c2, 1, 4], [karan, c5, 2, 30],
    [meera, c1, 2, 27], [meera, c3, 3, 45], [meera, c4, 0, null],
  ];
  for (const [learner, course, done, days] of plan) await enrol(learner, course, done, days);

  const hasComments = await prisma.activityLog.count({ where: { action: "COMMENT", courseId: c2.id } });
  if (!hasComments) {
    await log(c2.id, aarav.id, "COMMENT", { text: "The fire safety lesson was very clear, thanks!" }, 8);
    await log(c2.id, demo.id, "COMMENT", { text: "Glad it helped. Next batch gets a short quiz." }, 7);
    await log(c3.id, sneha.id, "COMMENT", { text: "Could we get a real example of a breach report?" }, 1);
  }

  console.log("Seed done.");
  console.log("Instructor: instructor@example.com / Instructor123");
  console.log("Learner:    aarav@example.com / Learner123");
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());