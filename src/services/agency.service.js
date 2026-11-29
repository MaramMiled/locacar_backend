import { AppError } from "../utils/app-error.js";
import { agencyRepository } from "../repositories/agency.repository.js";

async function getOrThrow(id) {
  const agency = await agencyRepository.findById(id);
  if (!agency) throw new AppError(404, "Agency not found");
  return agency;
}

export const agencyService = {
  list: (filters) => agencyRepository.findAll(filters),

  getById: getOrThrow,

  create: (data) => agencyRepository.create(data),

  // used by both PUT and PATCH: the validator already decided what data is allowed
  async update(id, data) {
    await getOrThrow(id);
    return agencyRepository.update(id, data);
  },

  async remove(id) {
    await getOrThrow(id);
    const vehicleCount = await agencyRepository.countVehicles(id);
    if (vehicleCount > 0) {
      throw new AppError(409, `Cannot delete: this agency still has ${vehicleCount} vehicle(s)`);
    }
    await agencyRepository.delete(id);
  },
};