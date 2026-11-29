import request from "supertest";
import { describe, it, expect, beforeEach } from "vitest";
import app from "../src/app.js";
import { prisma } from "../src/database/prisma.js";
import {
  resetDb, createUser, createClientWithProfile, createAgency, createVehicle, auth,
} from "./helpers.js";

let admin, agent, sara, lina, vehicle;

const DEC = { startDate: "2027-12-10", endDate: "2027-12-15" }; // 5 days

const book = (who, body = DEC) =>
  request(app).post("/api/reservations").set(auth(who)).send({ vehicleId: vehicle.id, ...body });

const act = (who, id, action) =>
  request(app).patch(`/api/reservations/${id}/${action}`).set(auth(who));

beforeEach(async () => {
  await resetDb();
  const agency = await createAgency();
  vehicle = await createVehicle(agency.id, { dailyPrice: 40 });
  admin = await createUser("ADMIN");
  agent = await createUser("AGENT");
  sara = await createClientWithProfile("sara@test.com");
  lina = await createClientWithProfile("lina@test.com");
});

describe("creating a reservation", () => {
  it("scenario 10: unknown vehicle → 404", async () => {
    const res = await book(sara, { ...DEC, vehicleId: 999999 });
    expect(res.status).toBe(404);
  });

  it("scenario 11: end before start → 400", async () => {
    const res = await book(sara, { startDate: "2027-12-15", endDate: "2027-12-10" });
    expect(res.status).toBe(400);
  });

  it("same start and end day → 400", async () => {
    const res = await book(sara, { startDate: "2027-12-10", endDate: "2027-12-10" });
    expect(res.status).toBe(400);
  });

  it("invalid date format → 400", async () => {
    const res = await book(sara, { startDate: "10/12/2027", endDate: "15/12/2027" });
    expect(res.status).toBe(400);
  });

  it("scenario 13: valid reservation → 201, PENDING, price = 5 days × 40", async () => {
    const res = await book(sara);
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe("PENDING");
    expect(Number(res.body.data.totalPrice)).toBe(200);
    expect(res.body.data.customerId).toBe(sara.customer.id);
  });

  it("scenario 12: overlapping periods → 409", async () => {
    expect((await book(sara)).status).toBe(201);
    expect((await book(lina, { startDate: "2027-12-12", endDate: "2027-12-14" })).status).toBe(409); // inside
    expect((await book(lina, { startDate: "2027-12-14", endDate: "2027-12-18" })).status).toBe(409); // overlaps the end
    expect((await book(lina, { startDate: "2027-12-08", endDate: "2027-12-11" })).status).toBe(409); // overlaps the start
  });

  it("periods that only touch are allowed (half-open intervals)", async () => {
    expect((await book(sara)).status).toBe(201);
    expect((await book(lina, { startDate: "2027-12-15", endDate: "2027-12-18" })).status).toBe(201);
    expect((await book(lina, { startDate: "2027-12-20", endDate: "2027-12-22" })).status).toBe(201);
  });

  it("an unavailable vehicle cannot be booked → 409", async () => {
    await prisma.vehicle.update({ where: { id: vehicle.id }, data: { isAvailable: false } });
    expect((await book(sara)).status).toBe(409);
  });

  it("a CLIENT cannot book for another customer → 403", async () => {
    const res = await book(sara, { ...DEC, customerId: lina.customer.id });
    expect(res.status).toBe(403);
  });

  it("a CLIENT without a profile → 400", async () => {
    const noProfile = await createUser("CLIENT", "noprofile@test.com");
    expect((await book(noProfile)).status).toBe(400);
  });

  it("an AGENT must give a customerId (400), then can book for a customer (201)", async () => {
    expect((await book(agent)).status).toBe(400);
    const res = await book(agent, { ...DEC, customerId: sara.customer.id });
    expect(res.status).toBe(201);
    expect(res.body.data.customerId).toBe(sara.customer.id);
  });

  it("two simultaneous requests for the same period: exactly one wins", async () => {
    const results = await Promise.all([book(sara), book(lina)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.reservation.count({ where: { vehicleId: vehicle.id } })).toBe(1);
  });
});

describe("cancelling and the status rules", () => {
  it("scenario 14: a CLIENT cancels their own reservation → 200 CANCELLED", async () => {
    const id = (await book(sara)).body.data.id;
    const res = await act(sara, id, "cancel");
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("CANCELLED");
  });

  it("scenario 15: the period is free again after the cancellation", async () => {
    const id = (await book(sara)).body.data.id;
    expect((await book(lina)).status).toBe(409);
    await act(sara, id, "cancel");
    expect((await book(lina)).status).toBe(201);
  });

  it("a CLIENT cannot cancel someone else's reservation → 403", async () => {
    const id = (await book(sara)).body.data.id;
    expect((await act(lina, id, "cancel")).status).toBe(403);
  });

  it("cancelling twice → 409", async () => {
    const id = (await book(sara)).body.data.id;
    await act(sara, id, "cancel");
    expect((await act(sara, id, "cancel")).status).toBe(409);
  });

  it("lifecycle: PENDING → CONFIRMED → COMPLETED, and COMPLETED is final", async () => {
    const id = (await book(sara)).body.data.id;

    expect((await act(sara, id, "confirm")).status).toBe(403); // CLIENT cannot confirm
    expect((await act(agent, id, "complete")).status).toBe(409); // not confirmed yet

    const confirmed = await act(agent, id, "confirm");
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.status).toBe("CONFIRMED");
    expect((await act(agent, id, "confirm")).status).toBe(409); // twice

    const completed = await act(agent, id, "complete");
    expect(completed.status).toBe(200);
    expect(completed.body.data.status).toBe("COMPLETED");

    expect((await act(sara, id, "cancel")).status).toBe(409); // final status
  });

  it("confirm re-checks availability → 409 if the vehicle became unavailable", async () => {
    const id = (await book(sara)).body.data.id;
    await prisma.vehicle.update({ where: { id: vehicle.id }, data: { isAvailable: false } });
    expect((await act(agent, id, "confirm")).status).toBe(409);
  });

  it("unknown reservation → 404, malformed id → 400", async () => {
    expect((await act(agent, 999999, "confirm")).status).toBe(404);
    expect((await act(agent, "abc", "confirm")).status).toBe(400);
  });

  it("a vehicle with an active reservation cannot be deleted → 409", async () => {
    await book(sara);
    const res = await request(app).delete(`/api/vehicles/${vehicle.id}`).set(auth(admin));
    expect(res.status).toBe(409);
  });
});

describe("reading reservations", () => {
  it("a CLIENT only sees their own reservations, an AGENT sees all", async () => {
    await book(sara);
    await book(lina, { startDate: "2028-01-10", endDate: "2028-01-12" });

    const mine = await request(app).get("/api/reservations").set(auth(sara));
    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0].customerId).toBe(sara.customer.id);

    const all = await request(app).get("/api/reservations").set(auth(agent));
    expect(all.body.data).toHaveLength(2);

    const filtered = await request(app)
      .get(`/api/reservations?customerId=${lina.customer.id}`)
      .set(auth(agent));
    expect(filtered.body.data).toHaveLength(1);
  });

  it("a CLIENT cannot read someone else's reservation → 403", async () => {
    const id = (await book(lina)).body.data.id;
    expect((await request(app).get(`/api/reservations/${id}`).set(auth(sara))).status).toBe(403);
    expect((await request(app).get(`/api/reservations/${id}`).set(auth(lina))).status).toBe(200);
  });

  it("scenario 18: recent?limit=5 → at most 5 results, newest first", async () => {
    // inserted directly with controlled creation dates, so the order is certain
    for (let i = 0; i < 7; i++) {
      await prisma.reservation.create({
        data: {
          customerId: sara.customer.id,
          vehicleId: vehicle.id,
          startDate: new Date(Date.UTC(2027, i, 1)),
          endDate: new Date(Date.UTC(2027, i, 5)),
          totalPrice: 160,
          status: "PENDING",
          createdAt: new Date(Date.UTC(2026, 0, i + 1)),
        },
      });
    }

    const res = await request(app).get("/api/reservations/recent?limit=5").set(auth(agent));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(5);

    const times = res.body.data.map((r) => new Date(r.createdAt).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(res.body.data[0].createdAt).toBe("2026-01-07T00:00:00.000Z");
  });

  it("recent with an invalid limit → 400", async () => {
    const res = await request(app).get("/api/reservations/recent?limit=500").set(auth(agent));
    expect(res.status).toBe(400);
  });
});