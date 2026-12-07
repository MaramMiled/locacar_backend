import { AppError } from "../utils/app-error.js";
import { countDays } from "../utils/dates.js";
import { reservationRepository } from "../repositories/reservation.repository.js";
import { customerRepository } from "../repositories/customer.repository.js";

// A CLIENT only ever sees their own reservations: we force the filter from the token
async function applyScope(authUser, filters) {
  if (authUser.role !== "CLIENT") return filters;
  const own = await customerRepository.findByUserId(authUser.id);
  if (!own) return null; 
  return { ...filters, customerId: own.id };
}

const TRANSITIONS = {
  cancel: { from: ["PENDING", "CONFIRMED"], to: "CANCELLED" },
  confirm: { from: ["PENDING"], to: "CONFIRMED" },
  complete: { from: ["CONFIRMED"], to: "COMPLETED" },
};

async function transition(action, authUser, id) {
  const { from, to } = TRANSITIONS[action];

  const preview = await reservationService.getById(authUser, id);

  return reservationRepository.withTransaction(async (repo) => {
    const vehicle = await repo.lockVehicle(preview.vehicleId);

    const current = await repo.findById(id);
    if (!from.includes(current.status)) {
      throw new AppError(409, `Cannot ${action} a reservation that is ${current.status}`);
    }

    if (action === "confirm") {
      if (!vehicle.isAvailable) {
        throw new AppError(409, "This vehicle is no longer available for rental");
      }
      const overlapping = await repo.countOverlapping({
        vehicleId: current.vehicleId,
        startDate: current.startDate,
        endDate: current.endDate,
        excludeId: id,
      });
      if (overlapping > 0) {
        throw new AppError(409, "This vehicle is no longer free for the requested period");
      }
    }

    return repo.updateStatus(id, to);
  });
}

export const reservationService = {
  async create(authUser, { vehicleId, startDate, endDate, customerId }) {
    let ownerId;
    if (authUser.role === "CLIENT") {
      const own = await customerRepository.findByUserId(authUser.id);
      if (!own) throw new AppError(400, "Create your customer profile before booking a vehicle");
      if (customerId !== undefined && customerId !== own.id) {
        throw new AppError(403, "You can only book for yourself");
      }
      ownerId = own.id;
    } else {
      if (!customerId) throw new AppError(400, "customerId is required");
      const customer = await customerRepository.findById(customerId);
      if (!customer) throw new AppError(404, "Customer not found");
      ownerId = customer.id;
    }

    const days = countDays(startDate, endDate);

    return reservationRepository.withTransaction(async (repo) => {
      const vehicle = await repo.lockVehicle(vehicleId);
      if (!vehicle) throw new AppError(404, "Vehicle not found");
      if (!vehicle.isAvailable) throw new AppError(409, "This vehicle is not available for rental");

      const overlapping = await repo.countOverlapping({ vehicleId, startDate, endDate });
      if (overlapping > 0) {
        throw new AppError(409, "This vehicle is already reserved for part of this period");
      }

      return repo.create({
        customerId: ownerId,
        vehicleId,
        startDate,
        endDate,
        totalPrice: vehicle.dailyPrice.mul(days), 
        status: "PENDING",
      });
    });
  },

  async list(authUser, filters) {
    const scoped = await applyScope(authUser, filters);
    if (!scoped) return [];
    return reservationRepository.findMany(scoped);
  },

  async recent(authUser, { limit }) {
    const scoped = await applyScope(authUser, { take: limit });
    if (!scoped) return [];
    return reservationRepository.findMany(scoped);
  },

  async getById(authUser, id) {
    const reservation = await reservationRepository.findById(id);

    if (authUser.role === "CLIENT") {
      const own = await customerRepository.findByUserId(authUser.id);
      if (!reservation || !own || reservation.customerId !== own.id) {
        throw new AppError(403, "You can only access your own reservations");
      }
    } else if (!reservation) {
      throw new AppError(404, "Reservation not found");
    }
    return reservation;
  },
    cancel: (authUser, id) => transition("cancel", authUser, id),
    confirm: (authUser, id) => transition("confirm", authUser, id),
    complete: (authUser, id) => transition("complete", authUser, id),
};