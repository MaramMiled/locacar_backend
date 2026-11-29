import { prisma } from "../database/prisma.js";

export const refreshTokenRepository = {
  create: (userId, expiresAt) =>
    prisma.refreshToken.create({ data: { userId, expiresAt } }),

  findById: (id) => prisma.refreshToken.findUnique({ where: { id } }),

  revoke: (id) =>
    prisma.refreshToken.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),

  revokeAllForUser: (userId) =>
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),

  // Refresh token rotation: revoke the old session and create a new one, atomically
  rotate: (oldId, userId, expiresAt) =>
    prisma.$transaction(async (tx) => {
      const { count } = await tx.refreshToken.updateMany({
        where: { id: oldId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (count === 0) return null; // already used: refuse
      return tx.refreshToken.create({ data: { userId, expiresAt } });
    }),
};