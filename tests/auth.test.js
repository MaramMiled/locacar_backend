import request from "supertest";
import { describe, it, expect, beforeEach } from "vitest";
import app from "../src/app.js";
import { resetDb, createUser, PASSWORD } from "./helpers.js";

const registerBody = { name: "Sara", email: "sara@test.com", password: PASSWORD };
const cookieOf = (res) => res.headers["set-cookie"][0].split(";")[0]; // "refreshToken=..."

beforeEach(resetDb);

describe("POST /api/auth/register", () => {
  it("scenario 1: valid data → 201 with role CLIENT and no password", async () => {
    const res = await request(app).post("/api/auth/register").send(registerBody);
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("CLIENT");
    expect(res.body.user).not.toHaveProperty("password");
  });

  it("scenario 2: role: ADMIN in the body is ignored → CLIENT", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ ...registerBody, role: "ADMIN" });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("CLIENT");
  });

  it("invalid email and short password → 400 with details", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "S", email: "not-an-email", password: "123" });
    expect(res.status).toBe(400);
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it("duplicate email → 409", async () => {
    await request(app).post("/api/auth/register").send(registerBody);
    const res = await request(app).post("/api/auth/register").send(registerBody);
    expect(res.status).toBe(409);
  });
});

describe("login and sessions", () => {
  beforeEach(() => createUser("CLIENT", "sara@test.com"));

  const login = (password = PASSWORD) =>
    request(app).post("/api/auth/login").send({ email: "sara@test.com", password });

  it("scenario 3: valid credentials → 200, access token and HttpOnly cookie", async () => {
    const res = await login();
    expect(res.status).toBe(200);
    expect(typeof res.body.accessToken).toBe("string");
    expect(res.body.user).not.toHaveProperty("password");
    expect(res.headers["set-cookie"][0]).toMatch(/^refreshToken=/);
    expect(res.headers["set-cookie"][0]).toMatch(/HttpOnly/i);
  });

  it("wrong password → 401", async () => {
    const res = await login("wrong-password");
    expect(res.status).toBe(401);
  });

  it("GET /api/auth/me: 401 without token, 200 with token", async () => {
    expect((await request(app).get("/api/auth/me")).status).toBe(401);

    const { body } = await login();
    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${body.accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("sara@test.com");
  });

  it("refresh rotates the session: the old cookie stops working", async () => {
    const cookie = cookieOf(await login());

    const first = await request(app).post("/api/auth/refresh").set("Cookie", cookie);
    expect(first.status).toBe(200);
    expect(typeof first.body.accessToken).toBe("string");

    const reuse = await request(app).post("/api/auth/refresh").set("Cookie", cookie);
    expect(reuse.status).toBe(401);
  });

  it("scenario 17: logout → 204, cookie deleted, session revoked", async () => {
    const cookie = cookieOf(await login());

    const res = await request(app).post("/api/auth/logout").set("Cookie", cookie);
    expect(res.status).toBe(204);
    expect(res.headers["set-cookie"][0]).toMatch(/refreshToken=;/);
    expect(res.headers["set-cookie"][0]).toMatch(/1970/); // already expired = deleted

    const after = await request(app).post("/api/auth/refresh").set("Cookie", cookie);
    expect(after.status).toBe(401);
  });
});