import { PrismaClient } from "@prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { env } from "../config/env.js";

// Break DATABASE_URL into the options the driver needs
const url = new URL(env.databaseUrl);

const adapter = new PrismaMariaDb({
  host: url.hostname,
  port: Number(url.port) || 3306,
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: url.pathname.slice(1),
  connectionLimit: 10,
  allowPublicKeyRetrieval: true, // needed for caching_sha2_password without TLS
});

export const prisma = new PrismaClient({ adapter });