import request from "supertest";
import { describe, it, expect, beforeEach } from "vitest";
import app from "../src/app.js";
import { prisma } from "../src/database/prisma.js";
import {
  resetDb, createUser, createClientWithProfile, createAgency, createVehicle, auth,
} from "./helpers.js";

let admin, agent, client, agency, vehicle;

const full = (overrides = {}) => ({
  brand: "Renault",
  model: "Clio",
  licensePlate: "BBB 222",
  category: "COMPACT",
  dailyPrice: 60,
  year: 2023,
  agencyId: agency.id,
  ...overrides,
});

beforeEach(async () => {
  await resetDb();
  agency = await createAgency();
  vehicle = await createVehicle(agency.id, { licensePlate: "AAA 111" });
  admin = await createUser("ADMIN");
  agent = await createUser("AGENT");
  client = await createUser("CLIENT");
});

describe("PUT and PATCH", () => {
  it("PUT replaces the vehicle → 200", async () => {
    const res = await request(app)
      .put(`/api/vehicles/${vehicle.id}`)
      .set(auth(admin))
      .send(full());
    expect(res.status).toBe(200);
    expect(res.body.data.licensePlate).toBe("BBB 222");
    expect(Number(res.body.data.dailyPrice)).toBe(60);
  });

  it("PUT with a missing field → 400", async () => {
    const res = await request(app)
      .put(`/api/vehicles/${vehicle.id}`)
      .set(auth(admin))
      .send({ brand: "Only a brand" });
    expect(res.status).toBe(400);
  });

  it("an AGENT can PATCH → 200", async () => {
    const res = await request(app)
      .patch(`/api/vehicles/${vehicle.id}`)
      .set(auth(agent))
      .send({ dailyPrice: 55 });
    expect(res.status).toBe(200);
    expect(Number(res.body.data.dailyPrice)).toBe(55);
    expect(res.body.data.brand).toBe("Toyota"); // unchanged
  });

  it("a CLIENT cannot PUT or PATCH → 403", async () => {
    expect((await request(app).put(`/api/vehicles/${vehicle.id}`).set(auth(client)).send(full())).status).toBe(403);
    expect((await request(app).patch(`/api/vehicles/${vehicle.id}`).set(auth(client)).send({ year: 2024 })).status).toBe(403);
  });

  it("PATCH with an empty body → 400", async () => {
    const res = await request(app).patch(`/api/vehicles/${vehicle.id}`).set(auth(admin)).send({});
    expect(res.status).toBe(400);
  });

  it("PATCH keeping its own plate → 200, taking another vehicle's plate → 409", async () => {
    await createVehicle(agency.id, { licensePlate: "CCC 333" });

    const own = await request(app)
      .patch(`/api/vehicles/${vehicle.id}`)
      .set(auth(admin))
      .send({ licensePlate: "AAA 111" });
    expect(own.status).toBe(200);

    const taken = await request(app)
      .patch(`/api/vehicles/${vehicle.id}`)
      .set(auth(admin))
      .send({ licensePlate: "ccc 333" }); // lower case: normalized to upper case
    expect(taken.status).toBe(409);
  });

  it("PATCH to an unknown agency → 404", async () => {
    const res = await request(app)
      .patch(`/api/vehicles/${vehicle.id}`)
      .set(auth(admin))
      .send({ agencyId: 999999 });
    expect(res.status).toBe(404);
  });

  it("PUT and PATCH on an unknown vehicle → 404", async () => {
    expect((await request(app).put("/api/vehicles/999999").set(auth(admin)).send(full())).status).toBe(404);
    expect((await request(app).patch("/api/vehicles/999999").set(auth(admin)).send({ year: 2024 })).status).toBe(404);
  });
});

describe("availability and details", () => {
  it("marking a vehicle unavailable is visible in the filter", async () => {
    await request(app).patch(`/api/vehicles/${vehicle.id}`).set(auth(admin)).send({ isAvailable: false });

    const unavailable = await request(app).get("/api/vehicles?available=false").set(auth(client));
    expect(unavailable.body.data).toHaveLength(1);

    const available = await request(app).get("/api/vehicles?available=true").set(auth(client));
    expect(available.body.data).toHaveLength(0);
  });

  it("the detail includes the agency", async () => {
    const res = await request(app).get(`/api/vehicles/${vehicle.id}`).set(auth(client));
    expect(res.status).toBe(200);
    expect(res.body.data.agency.id).toBe(agency.id);
  });
});

describe("deleting", () => {
  it("an unknown vehicle → 404", async () => {
    expect((await request(app).delete("/api/vehicles/999999").set(auth(admin))).status).toBe(404);
  });

  it("a vehicle that only has past reservations is still protected → 409", async () => {
    const sara = await createClientWithProfile("sara@test.com");
    await prisma.reservation.create({
      data: {
        customerId: sara.customer.id,
        vehicleId: vehicle.id,
        startDate: new Date("2027-05-01T00:00:00.000Z"),
        endDate: new Date("2027-05-05T00:00:00.000Z"),
        totalPrice: 160,
        status: "COMPLETED",
      },
    });
    const res = await request(app).delete(`/api/vehicles/${vehicle.id}`).set(auth(admin));
    expect(res.status).toBe(409);
  });
});
