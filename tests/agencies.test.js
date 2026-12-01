import request from "supertest";
import { describe, it, expect, beforeEach } from "vitest";
import app from "../src/app.js";
import { resetDb, createUser, createAgency, createVehicle, auth } from "./helpers.js";

let admin, agent, client;

const newAgency = (overrides = {}) => ({
  name: "LocaCar Sousse",
  address: "5 Rue de la Plage",
  city: "Sousse",
  phone: "+216 73 000 000",
  email: "sousse@locacar.com",
  ...overrides,
});

beforeEach(async () => {
  await resetDb();
  admin = await createUser("ADMIN");
  agent = await createUser("AGENT");
  client = await createUser("CLIENT");
});

describe("reading agencies", () => {
  it("no token → 401", async () => {
    expect((await request(app).get("/api/agencies")).status).toBe(401);
  });

  it("every role can list and read agencies → 200", async () => {
    const agency = await createAgency();
    for (const who of [admin, agent, client]) {
      const list = await request(app).get("/api/agencies").set(auth(who));
      expect(list.status).toBe(200);
      expect(list.body.data).toHaveLength(1);

      const one = await request(app).get(`/api/agencies/${agency.id}`).set(auth(who));
      expect(one.status).toBe(200);
      expect(one.body.data.id).toBe(agency.id);
    }
  });

  it("filters by city", async () => {
    await createAgency(); // Tunis
    await request(app).post("/api/agencies").set(auth(admin)).send(newAgency());

    const res = await request(app).get("/api/agencies?city=Sousse").set(auth(client));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].city).toBe("Sousse");
  });

  it("unknown agency → 404, malformed id → 400", async () => {
    expect((await request(app).get("/api/agencies/999999").set(auth(client))).status).toBe(404);
    expect((await request(app).get("/api/agencies/abc").set(auth(client))).status).toBe(400);
  });
});

describe("writing agencies", () => {
  it("ADMIN creates → 201", async () => {
    const res = await request(app).post("/api/agencies").set(auth(admin)).send(newAgency());
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe("LocaCar Sousse");
  });

  it("AGENT and CLIENT cannot create → 403", async () => {
    expect((await request(app).post("/api/agencies").set(auth(agent)).send(newAgency())).status).toBe(403);
    expect((await request(app).post("/api/agencies").set(auth(client)).send(newAgency())).status).toBe(403);
  });

  it("invalid data → 400 with details", async () => {
    const res = await request(app)
      .post("/api/agencies")
      .set(auth(admin))
      .send({ name: "X", city: "Tunis", phone: "abc", email: "not-an-email" });
    expect(res.status).toBe(400);
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it("PUT replaces everything → 200", async () => {
    const agency = await createAgency();
    const res = await request(app)
      .put(`/api/agencies/${agency.id}`)
      .set(auth(admin))
      .send(newAgency({ name: "Renamed", city: "Nabeul" }));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: "Renamed", city: "Nabeul" });
  });

  it("PUT with a missing field → 400", async () => {
    const agency = await createAgency();
    const res = await request(app)
      .put(`/api/agencies/${agency.id}`)
      .set(auth(admin))
      .send({ name: "Only a name" });
    expect(res.status).toBe(400);
  });

  it("PATCH changes only the given field → 200", async () => {
    const agency = await createAgency();
    const res = await request(app)
      .patch(`/api/agencies/${agency.id}`)
      .set(auth(admin))
      .send({ phone: "+216 71 999 999" });
    expect(res.status).toBe(200);
    expect(res.body.data.phone).toBe("+216 71 999 999");
    expect(res.body.data.name).toBe(agency.name); // unchanged
  });

  it("PATCH with an empty body → 400", async () => {
    const agency = await createAgency();
    const res = await request(app)
      .patch(`/api/agencies/${agency.id}`)
      .set(auth(admin))
      .send({});
    expect(res.status).toBe(400);
  });

  it("PUT and PATCH on an unknown agency → 404", async () => {
    expect((await request(app).put("/api/agencies/999999").set(auth(admin)).send(newAgency())).status).toBe(404);
    expect((await request(app).patch("/api/agencies/999999").set(auth(admin)).send({ city: "X1" })).status).toBe(404);
  });

  it("an AGENT cannot update → 403", async () => {
    const agency = await createAgency();
    const res = await request(app)
      .patch(`/api/agencies/${agency.id}`)
      .set(auth(agent))
      .send({ phone: "+216 71 999 999" });
    expect(res.status).toBe(403);
  });
});

describe("deleting agencies", () => {
  it("an agency that still has vehicles → 409", async () => {
    const agency = await createAgency();
    await createVehicle(agency.id);
    const res = await request(app).delete(`/api/agencies/${agency.id}`).set(auth(admin));
    expect(res.status).toBe(409);
  });

  it("an empty agency → 204, then it is gone (404)", async () => {
    const agency = await createAgency();
    expect((await request(app).delete(`/api/agencies/${agency.id}`).set(auth(admin))).status).toBe(204);
    expect((await request(app).get(`/api/agencies/${agency.id}`).set(auth(admin))).status).toBe(404);
  });

  it("a non-admin cannot delete → 403", async () => {
    const agency = await createAgency();
    expect((await request(app).delete(`/api/agencies/${agency.id}`).set(auth(agent))).status).toBe(403);
  });

  it("unknown agency → 404", async () => {
    expect((await request(app).delete("/api/agencies/999999").set(auth(admin))).status).toBe(404);
  });
});
