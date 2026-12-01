import request from "supertest";
import { describe, it, expect, beforeEach } from "vitest";
import app from "../src/app.js";
import { resetDb, createUser } from "./helpers.js";

beforeEach(async () => {
  await resetDb();
  await createUser("CLIENT", "sara@test.com");
});

describe("login rate limiter", () => {
  it("scenario 4: the 6th wrong attempt → 429", async () => {
    const wrongLogin = () =>
      request(app).post("/api/auth/login").send({ email: "sara@test.com", password: "wrong" });

    for (let attempt = 1; attempt <= 5; attempt++) {
      const res = await wrongLogin();
      expect(res.status, `attempt ${attempt}`).toBe(401);
    }

    const sixth = await wrongLogin();
    expect(sixth.status).toBe(429);
  });
});
