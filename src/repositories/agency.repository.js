import { prisma } from "../database/prisma.js";

export const agencyRepository = {
  findAll: ({ city } = {}) =>
    prisma.agency.findMany({
      where: city ? { city } : undefined,
      orderBy: { name: "asc" },
    }),

  findById: (id) => prisma.agency.findUnique({ where: { id } }),
  create: (data) => prisma.agency.create({ data }),
  update: (id, data) => prisma.agency.update({ where: { id }, data }),
  delete: (id) => prisma.agency.delete({ where: { id } }),

  countVehicles: (agencyId) => prisma.vehicle.count({ where: { agencyId } }),
};