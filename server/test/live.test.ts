// Scoreboard maths, simulator rules, replay order and restart-resume.
import type { AddressInfo } from "node:net";
import { createServer } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { migrate, pool } from "../src/db";
import { engine, Engine } from "../src/live/engine";
import { attachHub } from "../src/live/hub";
import { nextBall } from "../src/live/simulator";
import { computeScoreboard, type Ball } from "../src/shared/scoreboard";

const ball = (over: Partial<Ball>): Ball => ({
  seq: 1, matchId: "demo", game: 1, innings: 1, over: 1, ballInOver: 1, legal: true,
  batter: "A", nonStriker: "B", bowler: "C", runsBat: 0, extras: 0, extraType: null,
  wicket: false, dismissal: null, totalRuns: 0, totalWickets: 0, legalBalls: 1,
  target: null, createdAt: "", ...over,
});

describe("scoreboard", () => {
  it("a wide adds a run but not a ball", () => {
    const s = computeScoreboard([ball({ legal: false, extras: 1, extraType: "wide" })])!;
    expect([s.runs, s.overs]).toEqual([1, "0.0"]);
  });
  it("a no-ball hit for six is 7 runs and no ball", () => {
    const s = computeScoreboard([ball({ legal: false, runsBat: 6, extras: 1, extraType: "noball" })])!;
    expect([s.runs, s.overs]).toEqual([7, "0.0"]);
  });
  it("six legal balls make 1.0 and give the run rate", () => {
    const s = computeScoreboard(Array.from({ length: 6 }, (_, i) => ball({ seq: i + 1, runsBat: 1 })))!;
    expect([s.overs, s.runRate]).toEqual(["1.0", 6]);
  });
});

describe("simulator", () => {
  it("follows the rules over thousands of balls", () => {
    let last: Ball | null = null;
    let all: Ball[] = [];
    for (let i = 0; i < 3000; i++) {
      const b: Ball = nextBall("demo", last);
      if (!last || b.game !== last.game || b.innings !== last.innings) all = [];
      all.push(b);
      const s = computeScoreboard(all)!;
      expect([s.runs, s.wickets, s.legalBalls]).toEqual([b.totalRuns, b.totalWickets, b.legalBalls]);
      expect(b.legalBalls).toBeLessThanOrEqual(120);
      expect(b.totalWickets).toBeLessThanOrEqual(10);
      expect(b.batter).toBeTruthy();
      expect(b.batter).not.toBe(b.nonStriker);
      expect(b.seq).toBe(i + 1);
      last = b;
    }
    expect(last!.game).toBeGreaterThan(1);
  });
});

describe("replay", () => {
  const server = createServer();
  let url = "";
  beforeAll(async () => {
    await migrate();
    await engine.load();
    attachHub(server);
    await new Promise<void>((done) => server.listen(0, done));
    url = `ws://localhost:${(server.address() as AddressInfo).port}/ws?matchId=demo`;
  });
  afterAll(async () => {
    server.close();
    await pool.end();
  });

  it("sends missed balls first, then live ones, with no gap or duplicate", async () => {
    const start = (await engine.deliver()).seq;
    for (let i = 0; i < 5; i++) await engine.deliver();
    const seqs: number[] = [];
    const ws = new WebSocket(`${url}&since=${start}`);
    const done = new Promise<void>((resolve) =>
      ws.on("message", (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === "ball") seqs.push(msg.seq);
        if (seqs.length === 8) resolve();
      }),
    );
    await new Promise((open) => ws.on("open", open));
    for (let i = 0; i < 3; i++) await engine.deliver();
    await done;
    ws.close();
    expect(seqs).toEqual(Array.from({ length: 8 }, (_, i) => start + 1 + i));
  });

  it("a restarted engine continues the sequence", async () => {
    const before = (await engine.deliver()).seq;
    const restarted = new Engine();
    await restarted.load();
    expect((await restarted.deliver()).seq).toBe(before + 1);
  });
});
