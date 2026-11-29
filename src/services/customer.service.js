import { AppError } from "../utils/app-error.js";
import { customerRepository } from "../repositories/customer.repository.js";
import { userRepository } from "../repositories/user.repository.js";

async function getOrThrow(id) {
  const customer = await customerRepository.findById(id);
  if (!customer) throw new AppError(404, "Customer not found");
  return customer;
}

// A CLIENT may only touch the profile linked to THEIR token.
// We compare against their own profile, not against anything they sent.
async function assertCanAccess(authUser, customerId) {
  if (authUser.role !== "CLIENT") return;
  const own = await customerRepository.findByUserId(authUser.id);
  if (!own || own.id !== customerId) {
    throw new AppError(403, "You can only access your own profile");
  }
}

async function assertUnique({ email, drivingLicense }, ignoreId) {
  if (email) {
    const found = await customerRepository.findByEmail(email);
    if (found && found.id !== ignoreId) throw new AppError(409, "This email is already used by another customer");
  }
  if (drivingLicense) {
    const found = await customerRepository.findByDrivingLicense(drivingLicense);
    if (found && found.id !== ignoreId) throw new AppError(409, "This driving license number is already registered");
  }
}

export const customerService = {
  list: () => customerRepository.findAll(),

  async getMine(authUser) {
    const own = await customerRepository.findByUserId(authUser.id);
    if (!own) throw new AppError(404, "You have no customer profile yet");
    return own;
  },

  async getById(authUser, id) {
    await assertCanAccess(authUser, id);
    return getOrThrow(id);
  },

  async create(authUser, { userId, ...profile }) {
    let ownerId;

    if (authUser.role === "ADMIN") {
      if (!userId) throw new AppError(400, "userId is required when an admin creates a profile");
      const owner = await userRepository.findById(userId);
      if (!owner) throw new AppError(404, "User not found");
      if (owner.role !== "CLIENT") {
        throw new AppError(400, "Only CLIENT accounts can have a customer profile");
      }
      ownerId = userId;
    } else {
      // CLIENT: the owner is always the person in the token, whatever the body says
      ownerId = authUser.id;
    }

    if (await customerRepository.findByUserId(ownerId)) {
      throw new AppError(409, "This user already has a customer profile");
    }
    await assertUnique(profile);
    return customerRepository.create({ ...profile, userId: ownerId });
  },

  async update(authUser, id, data) {
    await assertCanAccess(authUser, id);
    await getOrThrow(id);
    await assertUnique(data, id);
    return customerRepository.update(id, data);
  },

  async remove(id) {
    await getOrThrow(id);
    const active = await customerRepository.countActiveReservations(id);
    if (active > 0) {
      throw new AppError(409, `Cannot delete: this customer has ${active} active reservation(s)`);
    }
    await customerRepository.delete(id);
  },
};