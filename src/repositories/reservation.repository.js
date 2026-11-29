import { prisma } from "../database/prisma.js";
import { ACTIVE_STATUSES } from "../utils/constants.js";

// never include customer.user: that would expose the password hash
const detailInclude = {
  vehicle: true,
  customer: { select: { id: true, firstName: true, lastName: true } },
};

// The same operations, bound to either the normal client or a transaction client
const methods = (db) => ({
  // Locks the vehicle row until the transaction ends, then reads it
  async lockVehicle(vehicleId) {
    await db.$queryRaw`SELECT id FROM Vehicle WHERE id = ${vehicleId} FOR UPDATE`;
    return db.vehicle.findUnique({ where: { id: vehicleId } });
  },

  // Active reservations of this vehicle that overlap [startDate, endDate)
  countOverlapping: ({ vehicleId, startDate, endDate, excludeId }) =>
    db.reservation.count({
      where: {
        vehicleId,
        status: { in: ACTIVE_STATUSES },
        startDate: { lt: endDate }, // existing starts before the new one ends
        endDate: { gt: startDate }, // existing ends after the new one starts
        ...(excludeId && { id: { not: excludeId } }),
      },
    }),

  create: (data) => db.reservation.create({ data, include: detailInclude }),
});

export const reservationRepository = {
  ...methods(prisma),

  // Everything the callback does is one atomic unit: if it throws, nothing is saved
  withTransaction: (callback) => prisma.$transaction((tx) => callback(methods(tx))),

  findById: (id) => prisma.reservation.findUnique({ where: { id }, include: detailInclude }),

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