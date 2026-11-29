import { prisma } from "../src/database/prisma.js";
import { hashPassword } from "../src/utils/password.js";

// DEVELOPMENT accounts only
const users = [
  { name: "Admin", email: "admin@locacar.com", password: "Admin123!", role: "ADMIN" },
  { name: "Agent", email: "agent@locacar.com", password: "Agent123!", role: "AGENT" },
];

for (const user of users) {
  await prisma.user.upsert({
    where: { email: user.email },
    update: {},
    create: { ...user, password: await hashPassword(user.password) },
  });
}

console.log("Seeded: admin@locacar.com and agent@locacar.com");
await prisma.$disconnect();