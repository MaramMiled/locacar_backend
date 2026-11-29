import { AppError } from "../utils/app-error.js";
import { vehicleRepository } from "../repositories/vehicle.repository.js";
import { agencyRepository } from "../repositories/agency.repository.js";

async function getOrThrow(id) {
  const vehicle = await vehicleRepository.findById(id);
  if (!vehicle) throw new AppError(404, "Vehicle not found");
  return vehicle;
}

async function assertAgencyExists(agencyId) {
  if (!(await agencyRepository.findById(agencyId))) {
    throw new AppError(404, "Agency not found");
  }
}

async function assertPlateFree(licensePlate, ignoreId) {
  const existing = await vehicleRepository.findByLicensePlate(licensePlate);
  if (existing && existing.id !== ignoreId) {
    throw new AppError(409, "A vehicle with this license plate already exists");
  }
}

export const vehicleService = {
  async list({ page, limit, sortBy, order, ...filters }) {
    const { items, total } = await vehicleRepository.findPage({
      filters,
      sortBy,
      order,
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      data: items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  },

  getById: getOrThrow,

  async create(data) {
    await assertAgencyExists(data.agencyId);
    await assertPlateFree(data.licensePlate);
    return vehicleRepository.create(data);
  },

  async update(id, data) {
    await getOrThrow(id);
    if (data.agencyId !== undefined) await assertAgencyExists(data.agencyId);
    if (data.licensePlate !== undefined) await assertPlateFree(data.licensePlate, id);
    return vehicleRepository.update(id, data);
  },

  async remove(id) {
    await getOrThrow(id);
    const active = await vehicleRepository.countActiveReservations(id);
    if (active > 0) {
      throw new AppError(409, `Cannot delete: this vehicle has ${active} active reservation(s)`);
    }
    await vehicleRepository.delete(id);
  },
};