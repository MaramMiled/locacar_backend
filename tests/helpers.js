import { prisma } from "../src/database/prisma.js";
import { hashPassword } from "../src/utils/password.js";
import { signAccessToken } from "../src/utils/jwt.js";

export const PASSWORD = "Secret123!";

// Children before parents, so foreign keys never block the deletes
export async function resetDb() {
  await prisma.reservation.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.agency.deleteMany();
  await prisma.user.deleteMany();
}

// Creates a user and a valid access token for it (no login request needed)
export async function createUser(role, email = `${role.toLowerCase()}@test.com`) {
  const user = await prisma.user.create({
    data: { name: role, email, password: await hashPassword(PASSWORD), role },
  });
  return { user, token: signAccessToken(user) };
}

let counter = 0;

export async function createClientWithProfile(email) {
  const { user, token } = await createUser("CLIENT", email);
  const n = ++counter;
  const customer = await prisma.customer.create({
    data: {
      firstName: "Test",
      lastName: email.split("@")[0],
      email: `profile-${email}`,
      phone: "+216 20 000 000",
      drivingLicense: `LIC-${n}`,
      userId: user.id,
    },
  });
  return { user, token, customer };
}

export const createAgency = () =>
  prisma.agency.create({
    data: {
      name: "LocaCar Test",
      address: "1 Test Street",
      city: "Tunis",
      phone: "+216 71 000 000",
      email: "agency@test.com",
    },
  });

export const createVehicle = (agencyId, overrides = {}) =>
  prisma.vehicle.create({
    data: {
      brand: "Toyota",
      model: "Yaris",
      licensePlate: `TEST-${++counter}`,
      category: "ECONOMY",
      dailyPrice: 40,
      year: 2022,
      agencyId,
      ...overrides,
    },
  });

export const auth = (who) => ({ Authorization: `Bearer ${who.token}` });