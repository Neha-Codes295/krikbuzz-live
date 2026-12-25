// Contract tests for Phase 1. Needs DATABASE_URL pointing at a TEST database.
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { seedAdmin } from "../src/auth";
import { migrate, pool } from "../src/db";
import { engine } from "../src/live/engine";

const fan = { email: `fan${Date.now()}@test.com`, password: "secret123", name: "Fan" };
const simulate = () => request(app).post("/api/matches/demo/simulate");

beforeAll(async () => {
  await migrate();
  await seedAdmin();
  await engine.load();
});
afterAll(() => pool.end());

describe("contract", () => {
  it("health", async () => {
    const res = await request(app).get("/api/health");
    expect(res.body).toEqual({ status: "ok" });
  });

  it("signup always creates a fan, even if a role is sent", async () => {
    const res = await request(app).post("/api/auth/signup").send({ ...fan, role: "admin" });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe("fan");
  });

  it("duplicate signup is 409", async () => {
    const res = await request(app).post("/api/auth/signup").send(fan);
    expect(res.status).toBe(409);
  });

  it("login works and a bad password is 401", async () => {
    const good = await request(app).post("/api/auth/login").send(fan);
    expect(good.status).toBe(200);
    const bad = await request(app).post("/api/auth/login").send({ ...fan, password: "wrong" });
    expect(bad.status).toBe(401);
  });

  it("matches include demo and balls is a list", async () => {
    const matches = await request(app).get("/api/matches");
    expect(matches.body.matches.map((m: { id: string }) => m.id)).toContain("demo");
    const balls = await request(app).get("/api/matches/demo/balls?since=0");
    expect(Array.isArray(balls.body.balls)).toBe(true);
  });

  it("simulate: 401 without token", async () => {
    expect((await simulate()).status).toBe(401);
  });

  it("simulate: 403 for a fan", async () => {
    const { body } = await request(app).post("/api/auth/login").send(fan);
    const res = await simulate().set("Authorization", `Bearer ${body.token}`);
    expect(res.status).toBe(403);
  });

  it("simulate: 200 for admin and delivers a ball", async () => {
    const { body } = await request(app)
      .post("/api/auth/login")
      .send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
    const res = await simulate().set("Authorization", `Bearer ${body.token}`);
    expect(res.status).toBe(200);
    expect(res.body.ball.seq).toBeGreaterThan(0);
  });
});
