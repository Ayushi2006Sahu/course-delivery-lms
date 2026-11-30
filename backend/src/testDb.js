const prisma = require("./db");

async function main() {
  const count = await prisma.user.count();
  console.log("Connected! Users in database:", count);
}

main()
  .catch((e) => console.error("Connection failed:", e.message))
  .finally(() => prisma.$disconnect());