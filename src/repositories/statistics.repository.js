import { prisma } from "../database/prisma.js";

export const statisticsRepository = {
  countVehicles: (where = {}) => prisma.vehicle.count({ where }),
  countCustomers: () => prisma.customer.count(),
  countReservations: (where = {}) => prisma.reservation.count({ where }),

  sumTotalPrice: (where) =>
    prisma.reservation.aggregate({ where, _sum: { totalPrice: true } }),

  countByStatus: (where) =>
    prisma.reservation.groupBy({ by: ["status"], where, _count: { _all: true } }),

  // Prisma's aggregate can't compute "endDate − startDate", so we fetch the periods
  findPeriods: (where) =>
    prisma.reservation.findMany({ where, select: { startDate: true, endDate: true } }),

  // groupBy + orderBy on the count + take 1 = "the most reserved vehicle"
  topVehicleGroup: (where) =>
    prisma.reservation.groupBy({
      by: ["vehicleId"],
      where,
      _count: { _all: true },
      orderBy: { _count: { vehicleId: "desc" } },
      take: 1,
    }),

  findVehicleSummary: (id) =>
    prisma.vehicle.findUnique({
      where: { id },
      select: { id: true, brand: true, model: true, licensePlate: true },
    }),
};