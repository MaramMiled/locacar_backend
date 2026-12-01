import request from "supertest";
import { describe, it, expect, beforeEach } from "vitest";
import app from "../src/app.js";
import { prisma } from "../src/database/prisma.js";
import {
  resetDb, createUser, createClientWithProfile, createAgency, createVehicle, auth,
} from "./helpers.js";

let admin, agent;

const profile = (overrides = {}) => ({
  firstName: "Nour",
  lastName: "Hamdi",
  email: "nour.profile@test.com",
  phone: "+216 20 555 555",
  drivingLicense: "LIC-NOUR-9",
  ...overrides,
});

const reserve = (customer, vehicle, status = "PENDING") =>
  prisma.reservation.create({
    data: {
      customerId: customer.id,
      vehicleId: vehicle.id,
      startDate: new Date("2027-05-01T00:00:00.000Z"),
      endDate: new Date("2027-05-05T00:00:00.000Z"),
      totalPrice: 160,
      status,
    },
  });

beforeEach(async () => {
  await resetDb();
  admin = await createUser("ADMIN");
  agent = await createUser("AGENT");
});

describe("creating a profile", () => {
  it("a CLIENT creates their own profile → 201, a userId in the body is ignored", async () => {
    const nour = await createUser("CLIENT", "nour@test.com");
    const res = await request(app)
      .post("/api/customers")
      .set(auth(nour))
      .send({ ...profile(), userId: admin.user.id });
    expect(res.status).toBe(201);
    expect(res.body.data.userId).toBe(nour.user.id);
  });

  it("a second profile for the same user → 409", async () => {
    const nour = await createClientWithProfile("nour@test.com");
    const res = await request(app).post("/api/customers").set(auth(nour)).send(profile());
    expect(res.status).toBe(409);
  });

  it("duplicate email or driving license → 409", async () => {
    const sara = await createClientWithProfile("sara@test.com");
    const nour = await createUser("CLIENT", "nour@test.com");

    const sameEmail = await request(app)
      .post("/api/customers")
      .set(auth(nour))
      .send(profile({ email: sara.customer.email }));
    expect(sameEmail.status).toBe(409);

    const sameLicense = await request(app)
      .post("/api/customers")
      .set(auth(nour))
      .send(profile({ drivingLicense: sara.customer.drivingLicense }));
    expect(sameLicense.status).toBe(409);
  });

  it("invalid data → 400", async () => {
    const nour = await createUser("CLIENT", "nour@test.com");
    const res = await request(app)
      .post("/api/customers")
      .set(auth(nour))
      .send({ firstName: "N", email: "bad", phone: "x" });
    expect(res.status).toBe(400);
  });

  it("an AGENT cannot create a profile → 403", async () => {
    const res = await request(app).post("/api/customers").set(auth(agent)).send(profile());
    expect(res.status).toBe(403);
  });

  it("ADMIN creates a profile for a CLIENT account → 201", async () => {
    const nour = await createUser("CLIENT", "nour@test.com");
    const res = await request(app)
      .post("/api/customers")
      .set(auth(admin))
      .send({ ...profile(), userId: nour.user.id });
    expect(res.status).toBe(201);
    expect(res.body.data.userId).toBe(nour.user.id);
  });

  it("ADMIN must give a userId → 400", async () => {
    const res = await request(app).post("/api/customers").set(auth(admin)).send(profile());
    expect(res.status).toBe(400);
  });

  it("ADMIN with an unknown userId → 404", async () => {
    const res = await request(app)
      .post("/api/customers")
      .set(auth(admin))
      .send({ ...profile(), userId: 999999 });
    expect(res.status).toBe(404);
  });

  it("ADMIN with a non-CLIENT account → 400", async () => {
    const res = await request(app)
      .post("/api/customers")
      .set(auth(admin))
      .send({ ...profile(), userId: agent.user.id });
    expect(res.status).toBe(400);
  });

  it("ADMIN for a user who already has a profile → 409", async () => {
    const sara = await createClientWithProfile("sara@test.com");
    const res = await request(app)
      .post("/api/customers")
      .set(auth(admin))
      .send({ ...profile(), userId: sara.user.id });
    expect(res.status).toBe(409);
  });
});

describe("my profile (/me)", () => {
  it("returns the profile → 200", async () => {
    const sara = await createClientWithProfile("sara@test.com");
    const res = await request(app).get("/api/customers/me").set(auth(sara));
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(sara.customer.id);
  });

  it("a CLIENT without a profile → 404", async () => {
    const nour = await createUser("CLIENT", "nour@test.com");
    const res = await request(app).get("/api/customers/me").set(auth(nour));
    expect(res.status).toBe(404);
  });

  it("an ADMIN → 403 (the route is for clients)", async () => {
    const res = await request(app).get("/api/customers/me").set(auth(admin));
    expect(res.status).toBe(403);
  });
});

describe("updating a profile", () => {
  it("a CLIENT replaces their own profile with PUT → 200", async () => {
    const sara = await createClientWithProfile("sara@test.com");
    const res = await request(app)
      .put(`/api/customers/${sara.customer.id}`)
      .set(auth(sara))
      .send(profile());
    expect(res.status).toBe(200);
    expect(res.body.data.lastName).toBe("Hamdi");
  });

  it("PUT with a missing field → 400", async () => {
    const sara = await createClientWithProfile("sara@test.com");
    const res = await request(app)
      .put(`/api/customers/${sara.customer.id}`)
      .set(auth(sara))
      .send({ firstName: "Only" });
    expect(res.status).toBe(400);
  });

  it("ADMIN edits any profile → 200, an unknown id → 404", async () => {
    const sara = await createClientWithProfile("sara@test.com");
    const ok = await request(app)
      .patch(`/api/customers/${sara.customer.id}`)
      .set(auth(admin))
      .send({ phone: "+216 99 000 000" });
    expect(ok.status).toBe(200);

    const missing = await request(app)
      .patch("/api/customers/999999")
      .set(auth(admin))
      .send({ phone: "+216 99 000 000" });
    expect(missing.status).toBe(404);
  });

  it("an AGENT cannot edit → 403", async () => {
    const sara = await createClientWithProfile("sara@test.com");
    const res = await request(app)
      .patch(`/api/customers/${sara.customer.id}`)
      .set(auth(agent))
      .send({ phone: "+216 99 000 000" });
    expect(res.status).toBe(403);
  });

  it("an email already used by another customer → 409", async () => {
    const sara = await createClientWithProfile("sara@test.com");
    const lina = await createClientWithProfile("lina@test.com");
    const res = await request(app)
      .patch(`/api/customers/${lina.customer.id}`)
      .set(auth(lina))
      .send({ email: sara.customer.email });
    expect(res.status).toBe(409);
  });
});

describe("deleting a profile", () => {
  it("ADMIN deletes a profile without reservations → 204", async () => {
    const sara = await createClientWithProfile("sara@test.com");
    const res = await request(app).delete(`/api/customers/${sara.customer.id}`).set(auth(admin));
    expect(res.status).toBe(204);
  });

  it("a profile with an active reservation → 409", async () => {
    const sara = await createClientWithProfile("sara@test.com");
    const agency = await createAgency();
    const vehicle = await createVehicle(agency.id);
    await reserve(sara.customer, vehicle, "PENDING");

    const res = await request(app).delete(`/api/customers/${sara.customer.id}`).set(auth(admin));
    expect(res.status).toBe(409);
  });

  it("a CLIENT or an AGENT cannot delete → 403", async () => {
    const sara = await createClientWithProfile("sara@test.com");
    expect((await request(app).delete(`/api/customers/${sara.customer.id}`).set(auth(sara))).status).toBe(403);
    expect((await request(app).delete(`/api/customers/${sara.customer.id}`).set(auth(agent))).status).toBe(403);
  });

  it("an unknown profile → 404", async () => {
    const res = await request(app).delete("/api/customers/999999").set(auth(admin));
    expect(res.status).toBe(404);
  });
});
