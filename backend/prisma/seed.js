const bcrypt = require("bcryptjs");
const prisma = require("../src/db");

async function main() {
  const passwordHash = await bcrypt.hash("Instructor123", 10);
  const instructor = await prisma.user.upsert({
    where: { email: "instructor@example.com" },
    update: {},
    create: {
      name: "Demo Instructor",
      email: "instructor@example.com",
      passwordHash,
      role: "INSTRUCTOR",
    },
  });
  console.log("Instructor ready:", instructor.email);
}

main().finally(() => prisma.$disconnect());