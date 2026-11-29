import { prisma } from "../database/prisma.js";

// the password column is never selected, except in findByEmail (login needs it)
const publicSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
  updatedAt: true,
};

export const userRepository = {
  findByEmail: (email) => prisma.user.findUnique({ where: { email } }),
  findById: (id) => prisma.user.findUnique({ where: { id }, select: publicSelect }),
  create: (data) => prisma.user.create({ data, select: publicSelect }),
};