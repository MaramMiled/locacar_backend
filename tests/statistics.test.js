import request from "supertest";
import { describe, it, expect, beforeEach } from "vitest";
import app from "../src/app.js";
import { resetDb, createUser, createAgency, createVehicle, auth } from "./helpers.js";

let admin, client;

beforeEach(async () => {
  await resetDb();
  admin = await createUser("ADMIN");
  client = await createUser("CLIENT");
});

describe("statistics", () => {
  it("only ADMIN: no token → 401, CLIENT → 403", async () => {
    expect((await request(app).get("/api/statistics/general")).status).toBe(401);
    expect((await request(app).get("/api/statistics/general").set(auth(client))).status).toBe(403);
  });

  it("general statistics count the data", async () => {
    const agency = await createAgency();
    await createVehicle(agency.id);
    await createVehicle(agency.id, { isAvailable: false });

    const res = await request(app).get("/api/statistics/general").set(auth(admin));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ totalVehicles: 2, availableVehicles: 1, totalReservations: 0 });
  });

  it("a year without data returns zeros, not an error", async () => {
    const res = await request(app).get("/api/statistics/reservations?year=2030").set(auth(admin));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ totalReservations: 0, revenue: 0, mostReservedVehicle: null });
  });

  it("invalid year → 400", async () => {
    const res = await request(app).get("/api/statistics/reservations?year=abc").set(auth(admin));
    expect(res.status).toBe(400);
  });
});