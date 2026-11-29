import request from "supertest";
import { describe, it, expect, beforeEach } from "vitest";
import app from "../src/app.js";
import { resetDb, createUser, createAgency, createVehicle, auth } from "./helpers.js";

let admin, agent, client, agency;

const newVehicle = (overrides = {}) => ({
  brand: "Toyota",
  model: "Yaris",
  licensePlate: "111 TUN 1",
  category: "ECONOMY",
  dailyPrice: 40,
  year: 2022,
  agencyId: agency.id,
  ...overrides,
});

beforeEach(async () => {
  await resetDb();
  agency = await createAgency();
  admin = await createUser("ADMIN");
  agent = await createUser("AGENT");
  client = await createUser("CLIENT");
});

describe("reading vehicles", () => {
  it("scenario 5: no token → 401", async () => {
    const res = await request(app).get("/api/vehicles");
    expect(res.status).toBe(401);
  });

  it("scenario 6: CLIENT token → 200 with data and pagination", async () => {
    await createVehicle(agency.id);
    const res = await request(app).get("/api/vehicles").set(auth(client));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination).toMatchObject({ page: 1, limit: 10, total: 1 });
  });

  it("filters, sorting and pagination work together", async () => {
    await createVehicle(agency.id, { brand: "Toyota", dailyPrice: 40 });
    await createVehicle(agency.id, { brand: "Toyota", dailyPrice: 90, category: "SUV" });
    await createVehicle(agency.id, { brand: "Mercedes", dailyPrice: 250, category: "LUXURY" });

    const cheap = await request(app).get("/api/vehicles?maxPrice=100").set(auth(client));
    expect(cheap.body.pagination.total).toBe(2);

    const suv = await request(app).get("/api/vehicles?category=SUV").set(auth(client));
    expect(suv.body.data).toHaveLength(1);

    const page = await request(app)
      .get("/api/vehicles?sortBy=dailyPrice&order=desc&page=1&limit=1")
      .set(auth(client));
    expect(page.body.data).toHaveLength(1);
    expect(Number(page.body.data[0].dailyPrice)).toBe(250);
    expect(page.body.pagination.totalPages).toBe(3);
  });

  it("invalid query (limit too big) → 400", async () => {
    const res = await request(app).get("/api/vehicles?limit=500").set(auth(client));
    expect(res.status).toBe(400);
  });

  it("unknown vehicle → 404, malformed id → 400", async () => {
    expect((await request(app).get("/api/vehicles/999999").set(auth(client))).status).toBe(404);
    expect((await request(app).get("/api/vehicles/abc").set(auth(client))).status).toBe(400);
  });
});

describe("writing vehicles", () => {
  it("scenario 7: CLIENT creates → 403", async () => {
    const res = await request(app).post("/api/vehicles").set(auth(client)).send(newVehicle());
    expect(res.status).toBe(403);
  });

  it("scenario 8: ADMIN with an invalid price → 400", async () => {
    const res = await request(app)
      .post("/api/vehicles")
      .set(auth(admin))
      .send(newVehicle({ dailyPrice: -5 }));
    expect(res.status).toBe(400);
  });

  it("ADMIN and AGENT can create → 201", async () => {
    const a = await request(app).post("/api/vehicles").set(auth(admin)).send(newVehicle());
    expect(a.status).toBe(201);
    const b = await request(app)
      .post("/api/vehicles")
      .set(auth(agent))
      .send(newVehicle({ licensePlate: "222 TUN 2" }));
    expect(b.status).toBe(201);
  });

  it("scenario 9: same license plate twice → second is refused (409)", async () => {
    const first = await request(app).post("/api/vehicles").set(auth(admin)).send(newVehicle());
    expect(first.status).toBe(201);
    const second = await request(app).post("/api/vehicles").set(auth(admin)).send(newVehicle());
    expect(second.status).toBe(409);
  });

  it("unknown agency → 404", async () => {
    const res = await request(app)
      .post("/api/vehicles")
      .set(auth(admin))
      .send(newVehicle({ agencyId: 999999 }));
    expect(res.status).toBe(404);
  });

  it("delete: AGENT → 403, ADMIN → 204", async () => {
    const vehicle = await createVehicle(agency.id);
    expect((await request(app).delete(`/api/vehicles/${vehicle.id}`).set(auth(agent))).status).toBe(403);
    expect((await request(app).delete(`/api/vehicles/${vehicle.id}`).set(auth(admin))).status).toBe(204);
  });
});