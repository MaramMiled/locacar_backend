import request from "supertest";
import jwt from "jsonwebtoken";
import { describe, it, expect, beforeEach, vi } from "vitest";
import app from "../src/app.js";
import { prisma } from "../src/database/prisma.js";
import { errorHandler } from "../src/middlewares/errorHandler.js";
import { AppError } from "../src/utils/app-error.js";
import {
  resetDb, createUser, createClientWithProfile, createAgency, createVehicle, auth, PASSWORD,
} from "./helpers.js";

const DAY = 24 * 60 * 60 * 1000;

const reserve = (customer, vehicle, start, end, status, totalPrice) =>
  prisma.reservation.create({
    data: {
      customerId: customer.id,
      vehicleId: vehicle.id,
      startDate: new Date(`${start}T00:00:00.000Z`),
      endDate: new Date(`${end}T00:00:00.000Z`),
      totalPrice,
      status,
    },
  });

beforeEach(resetDb);

/* ---------- errorHandler, tested directly with fake errors ---------- */
describe("errorHandler", () => {
  const run = (err) => {
    const res = {
      statusCode: null,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };
    errorHandler(err, {}, res, () => {});
    return res;
  };

  it("an AppError keeps its status and message", () => {
    const res = run(new AppError(422, "Custom problem", [{ path: "x", message: "bad" }]));
    expect(res.statusCode).toBe(422);
    expect(res.body.error.message).toBe("Custom problem");
    expect(res.body.error.details).toHaveLength(1);
  });

  it("invalid JSON → 400", () => {
    const err = new Error("bad json");
    err.type = "entity.parse.failed";
    expect(run(err).statusCode).toBe(400);
  });

  it("invalid or expired JWT → 401", () => {
    const invalid = new Error("x"); invalid.name = "JsonWebTokenError";
    const expired = new Error("x"); expired.name = "TokenExpiredError";
    expect(run(invalid).statusCode).toBe(401);
    expect(run(expired).statusCode).toBe(401);
  });

  it("Prisma errors: P2002 → 409, P2003 → 409, P2025 → 404", () => {
    expect(run(Object.assign(new Error("x"), { code: "P2002" })).statusCode).toBe(409);
    expect(run(Object.assign(new Error("x"), { code: "P2003" })).statusCode).toBe(409);
    expect(run(Object.assign(new Error("x"), { code: "P2025" })).statusCode).toBe(404);
  });

  it("an unexpected error → 500 without leaking details", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = run(new Error("database password is hunter2"));
    expect(res.statusCode).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("hunter2");
    spy.mockRestore();
  });
});

/* ---------- authentication edge cases ---------- */
describe("authentication edge cases", () => {
  const login = () =>
    request(app).post("/api/auth/login").send({ email: "sara@test.com", password: PASSWORD });
  const cookieOf = (res) => res.headers["set-cookie"][0].split(";")[0];

  beforeEach(() => createUser("CLIENT", "sara@test.com"));

  it("a garbage token → 401", async () => {
    const res = await request(app).get("/api/auth/me").set("Authorization", "Bearer garbage");
    expect(res.status).toBe(401);
  });

  it("an Authorization header that is not Bearer → 401", async () => {
    const res = await request(app).get("/api/auth/me").set("Authorization", "Basic abc");
    expect(res.status).toBe(401);
  });

  it("refresh without a cookie → 401", async () => {
    expect((await request(app).post("/api/auth/refresh")).status).toBe(401);
  });

  it("refresh with a garbage cookie → 401", async () => {
    const res = await request(app).post("/api/auth/refresh").set("Cookie", "refreshToken=garbage");
    expect(res.status).toBe(401);
  });

  it("refresh with an expired refresh token → 401", async () => {
    const expired = jwt.sign({}, process.env.JWT_REFRESH_SECRET, {
      subject: "1",
      jwtid: "1",
      expiresIn: -10,
    });
    const res = await request(app).post("/api/auth/refresh").set("Cookie", `refreshToken=${expired}`);
    expect(res.status).toBe(401);
  });

  it("logout without a cookie still succeeds → 204", async () => {
    expect((await request(app).post("/api/auth/logout")).status).toBe(204);
  });

  it("logout-all requires a token → 401", async () => {
    expect((await request(app).post("/api/auth/logout-all")).status).toBe(401);
  });

  it("logout-all revokes every session → 204, then refresh fails → 401", async () => {
    const first = await login();
    const second = await login();

    const res = await request(app)
      .post("/api/auth/logout-all")
      .set("Authorization", `Bearer ${first.body.accessToken}`);
    expect(res.status).toBe(204);

    for (const session of [first, second]) {
      const after = await request(app).post("/api/auth/refresh").set("Cookie", cookieOf(session));
      expect(after.status).toBe(401);
    }
  });

  it("a valid token for a user that no longer exists: /me → 404", async () => {
    const ghost = await createUser("CLIENT", "ghost@test.com");
    await prisma.user.delete({ where: { id: ghost.user.id } });
    const res = await request(app).get("/api/auth/me").set(auth(ghost));
    expect(res.status).toBe(404);
  });
});

/* ---------- reservations edge cases ---------- */
describe("reservations edge cases", () => {
  it("a CLIENT without a profile sees no reservations and cannot read one", async () => {
    const ghost = await createUser("CLIENT", "ghost@test.com");
    const list = await request(app).get("/api/reservations").set(auth(ghost));
    expect(list.status).toBe(200);
    expect(list.body.data).toEqual([]);

    const recent = await request(app).get("/api/reservations/recent").set(auth(ghost));
    expect(recent.body.data).toEqual([]);

    expect((await request(app).get("/api/reservations/1").set(auth(ghost))).status).toBe(403);
  });

  it("an AGENT asking for an unknown reservation → 404", async () => {
    const agent = await createUser("AGENT");
    expect((await request(app).get("/api/reservations/999999").set(auth(agent))).status).toBe(404);
  });

  it("filtering by status", async () => {
    const agent = await createUser("AGENT");
    const sara = await createClientWithProfile("sara@test.com");
    const vehicle = await createVehicle((await createAgency()).id);
    await reserve(sara.customer, vehicle, "2027-05-01", "2027-05-05", "CANCELLED", 160);
    await reserve(sara.customer, vehicle, "2027-06-01", "2027-06-05", "PENDING", 160);

    const res = await request(app).get("/api/reservations?status=CANCELLED").set(auth(agent));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].status).toBe("CANCELLED");

    expect((await request(app).get("/api/reservations?status=NOPE").set(auth(agent))).status).toBe(400);
  });
});

/* ---------- statistics with real data ---------- */
describe("statistics with data", () => {
  it("computes revenue, average duration and the most reserved vehicle", async () => {
    const admin = await createUser("ADMIN");
    const sara = await createClientWithProfile("sara@test.com");
    const agency = await createAgency();
    const v1 = await createVehicle(agency.id, { dailyPrice: 40 });
    const v2 = await createVehicle(agency.id, { dailyPrice: 40 });

    await reserve(sara.customer, v1, "2027-03-01", "2027-03-05", "COMPLETED", 160); // 4 days
    await reserve(sara.customer, v1, "2027-04-01", "2027-04-07", "CONFIRMED", 240); // 6 days
    await reserve(sara.customer, v2, "2027-05-01", "2027-05-03", "PENDING", 80); // 2 days
    await reserve(sara.customer, v2, "2027-06-01", "2027-06-10", "CANCELLED", 360); // ignored

    const res = await request(app).get("/api/statistics/reservations?year=2027").set(auth(admin));
    expect(res.status).toBe(200);

    const stats = res.body.data;
    expect(stats.year).toBe(2027);
    expect(stats.totalReservations).toBe(4);
    expect(stats.byStatus).toEqual({ PENDING: 1, CONFIRMED: 1, CANCELLED: 1, COMPLETED: 1 });
    expect(stats.revenue).toBe(160); // completed reservations only
    expect(stats.averageDurationDays).toBe(4); // (4 + 6 + 2) / 3, cancelled ignored
    expect(stats.mostReservedVehicle.id).toBe(v1.id);
    expect(stats.mostReservedVehicle.reservations).toBe(2);
  });

  it("counts a confirmed reservation that includes today as 'ongoing'", async () => {
    const admin = await createUser("ADMIN");
    const sara = await createClientWithProfile("sara@test.com");
    const vehicle = await createVehicle((await createAgency()).id);

    const now = new Date();
    const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    await prisma.reservation.create({
      data: {
        customerId: sara.customer.id,
        vehicleId: vehicle.id,
        startDate: new Date(midnight - DAY),
        endDate: new Date(midnight + 2 * DAY),
        totalPrice: 120,
        status: "CONFIRMED",
      },
    });

    const res = await request(app).get("/api/statistics/general").set(auth(admin));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      totalVehicles: 1,
      totalCustomers: 1,
      totalReservations: 1,
      ongoingReservations: 1,
    });
  });
});
