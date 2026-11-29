import { prisma } from "../database/prisma.js";
import { ACTIVE_STATUSES } from "../utils/constants.js";

function buildWhere({ brand, category, maxPrice, available }) {
  return {
    ...(brand && { brand: { contains: brand } }),
    ...(category && { category }),
    ...(maxPrice !== undefined && { dailyPrice: { lte: maxPrice } }),
    ...(available !== undefined && { isAvailable: available }),
  };
}

export const vehicleRepository = {
  async findPage({ filters, sortBy, order, skip, take }) {
    const where = buildWhere(filters);
    // the two queries don't depend on each other: run them in parallel
    const [items, total] = await Promise.all([
      prisma.vehicle.findMany({ where, orderBy: { [sortBy]: order }, skip, take }),
      prisma.vehicle.count({ where }),
    ]);
    return { items, total };
  },

  findById: (id) => prisma.vehicle.findUnique({ where: { id }, include: { agency: true } }),
  findByLicensePlate: (licensePlate) => prisma.vehicle.findUnique({ where: { licensePlate } }),
  create: (data) => prisma.vehicle.create({ data }),
  update: (id, data) => prisma.vehicle.update({ where: { id }, data }),
  delete: (id) => prisma.vehicle.delete({ where: { id } }),

  countActiveReservations: (vehicleId) =>
    prisma.reservation.count({ where: { vehicleId, status: { in: ACTIVE_STATUSES } } }),
};