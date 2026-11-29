import { prisma } from "../database/prisma.js";
import { ACTIVE_STATUSES } from "../utils/constants.js";

export const customerRepository = {
  findAll: () => prisma.customer.findMany({ orderBy: { lastName: "asc" } }),
  findById: (id) => prisma.customer.findUnique({ where: { id } }),
  findByUserId: (userId) => prisma.customer.findUnique({ where: { userId } }),
  findByEmail: (email) => prisma.customer.findUnique({ where: { email } }),
  findByDrivingLicense: (drivingLicense) =>
    prisma.customer.findUnique({ where: { drivingLicense } }),

  create: (data) => prisma.customer.create({ data }),
  update: (id, data) => prisma.customer.update({ where: { id }, data }),
  delete: (id) => prisma.customer.delete({ where: { id } }),

  countActiveReservations: (customerId) =>
    prisma.reservation.count({ where: { customerId, status: { in: ACTIVE_STATUSES } } }),
};