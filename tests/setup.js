import { afterAll } from "vitest";
import { prisma } from "../src/database/prisma.js";

// Safety: refuse to run if the database is not clearly a test database
const dbName = new URL(process.env.DATABASE_URL).pathname;
if (!dbName.includes("test")) {
  throw new Error(`Refusing to run tests on database "${dbName}": its name must contain "test"`);
}

afterAll(async () => {
  await prisma.$disconnect();
});