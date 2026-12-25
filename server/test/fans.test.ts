// Predictions (lock, duplicate, scoring) and chat (moderation, rate limit).
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { migrate, pool } from "../src/db";
import { engine } from "../src/live/engine";
import { bucketPoints, openOver } from "../src/shared/scoreboard";

let auth = "";
beforeAll(async () => {
  await migrate();
  await engine.load();
  await engine.deliver();
  const res = await request(app).post("/api/auth/signup")
    .send({ email: `p${Date.now()}@test.com`, password: "secret123", name: "P" });
  auth = `Bearer ${res.body.token}`;
});
afterAll(() => pool.end());

const post = (path: string, body: object) =>
  request(app).post(`/api/matches/demo/${path}`).set("Authorization", auth).send(body);

describe("fans", () => {
  it("scores 10, 3 or 0", () => {
    expect([bucketPoints("0-5", 4), bucketPoints("6-10", 4), bucketPoints("11+", 4)]).toEqual([10, 3, 0]);
  });
  it("saves once, rejects a duplicate and a locked over", async () => {
    const open = await engine.exclusive(async (o) => o ?? openOver(null)!);
    const body = { innings: open.innings, over: open.over, bucket: "6-10" };
    expect((await post("predictions", body)).status).toBe(201);
    expect((await post("predictions", body)).status).toBe(409);
    const other = { ...body, over: open.over === 20 ? 19 : open.over + 1 };
    expect((await post("predictions", other)).status).toBe(423);
  });
  it("blocks abuse with 422 and the sixth message with 429", async () => {
    expect((await post("chat", { text: "you idiot" })).status).toBe(422);
    for (let i = 0; i < 4; i++) expect((await post("chat", { text: `hi ${i}` })).status).toBe(201);
    expect((await post("chat", { text: "one more" })).status).toBe(429);
  });
});
