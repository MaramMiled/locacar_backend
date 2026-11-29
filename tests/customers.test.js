import request from "supertest";
import { describe, it, expect, beforeEach } from "vitest";
import app from "../src/app.js";
import { resetDb, createUser, createClientWithProfile, auth } from "./helpers.js";

let agent, sara, lina;

beforeEach(async () => {
  await resetDb();
  agent = await createUser("AGENT");
  sara = await createClientWithProfile("sara@test.com");
  lina = await createClientWithProfile("lina@test.com");
});

describe("customer ownership", () => {
  it("scenario 16: a CLIENT reading another client's profile → 403", async () => {
    const res = await request(app).get(`/api/customers/${lina.customer.id}`).set(auth(sara));
    expect(res.status).toBe(403);
  });

  it("a CLIENT reading their own profile → 200", async () => {
    const res = await request(app).get(`/api/customers/${sara.customer.id}`).set(auth(sara));
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(sara.customer.id);
  });

  it("a CLIENT cannot edit another profile → 403, but can edit their own → 200", async () => {
    const other = await request(app)
      .patch(`/api/customers/${lina.customer.id}`)
      .set(auth(sara))
      .send({ phone: "+216 99 999 999" });
    expect(other.status).toBe(403);

    const own = await request(app)
      .patch(`/api/customers/${sara.customer.id}`)
      .set(auth(sara))
      .send({ phone: "+216 99 999 999" });
    expect(own.status).toBe(200);
    expect(own.body.data.phone).toBe("+216 99 999 999");
  });

  it("a CLIENT cannot list all customers → 403, an AGENT can → 200", async () => {
    expect((await request(app).get("/api/customers").set(auth(sara))).status).toBe(403);
    const res = await request(app).get("/api/customers").set(auth(agent));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
  });

  it("a role in a PATCH body is dropped → 400 (nothing left to update)", async () => {
    const res = await request(app)
      .patch(`/api/customers/${sara.customer.id}`)
      .set(auth(sara))
      .send({ role: "ADMIN" });
    expect(res.status).toBe(400);
  });

  it("duplicate driving license → 409", async () => {
    const res = await request(app)
      .patch(`/api/customers/${lina.customer.id}`)
      .set(auth(lina))
      .send({ drivingLicense: sara.customer.drivingLicense });
    expect(res.status).toBe(409);
  });
});