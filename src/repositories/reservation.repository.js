import { prisma } from "../database/prisma.js";
import { ACTIVE_STATUSES } from "../utils/constants.js";

// never include customer.user: that would expose the password hash
const detailInclude = {
  vehicle: true,
  customer: { select: { id: true, firstName: true, lastName: true } },
};

const methods = (db) => ({
  async lockVehicle(vehicleId) {
    await db.$queryRaw`SELECT id FROM Vehicle WHERE id = ${vehicleId} FOR UPDATE`;
    return db.vehicle.findUnique({ where: { id: vehicleId } });
  },

  countOverlapping: ({ vehicleId, startDate, endDate, excludeId }) =>
    db.reservation.count({
      where: {
        vehicleId,
        status: { in: ACTIVE_STATUSES },
        startDate: { lt: endDate },
        endDate: { gt: startDate },
        ...(excludeId && { id: { not: excludeId } }),
      },
    }),

  findById: (id) => db.reservation.findUnique({ where: { id }, include: detailInclude }),

  create: (data) => db.reservation.create({ data, include: detailInclude }),

  updateStatus: (id, status) =>
    db.reservation.update({ where: { id }, data: { status }, include: detailInclude }),
});

export const reservationRepository = {
  ...methods(prisma),

  withTransaction: (callback) => prisma.$transaction((tx) => callback(methods(tx))),

  findMany: ({ customerId, vehicleId, status, take } = {}) =>
    prisma.reservation.findMany({
      where: {
        ...(customerId && { customerId }),
        ...(vehicleId && { vehicleId }),
        ...(status && { status }),
      },
      orderBy: { createdAt: "desc" },
      take,
      include: detailInclude,
    }),
};