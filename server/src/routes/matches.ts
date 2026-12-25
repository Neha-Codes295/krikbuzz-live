// Everything under /api/matches. Names and paths follow the brief exactly.
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireAuth, requireRole } from "../auth";
import { z } from "zod";
import { pool } from "../db";
import { askMatch } from "../ai/ask";
import { moderate, waitSeconds } from "../chat";
import { engine } from "../live/engine";
import { leaderboard } from "../live/scoring";
import { ballsSince } from "../live/store";

export const matchesRouter = Router();

matchesRouter.get("/", async (_req, res) => {
  const result = await pool.query(
    `SELECT id, team_a AS "teamA", team_b AS "teamB", status, summary,
       (SELECT COALESCE(max(seq), 0) FROM balls WHERE match_id = matches.id) AS "lastSeq"
     FROM matches ORDER BY created_at`,
  );
  res.json({ matches: result.rows });
});

matchesRouter.get("/:id/balls", async (req, res) => {
  const since = Number(req.query.since ?? 0);
  if (!Number.isInteger(since) || since < 0 || since > 2_147_483_647) {
    return res.status(400).json({ error: "since must be a whole number" });
  }
  res.json({ balls: await ballsSince(String(req.params.id), since) });
});

// Only the demo match exists.
matchesRouter.param("id", (_req, res, next, id) =>
  id === "demo" ? next() : res.status(404).json({ error: "Unknown match" }));

matchesRouter.get("/:id/leaderboard", async (req, res) => {
  res.json({ leaderboard: await leaderboard(String(req.params.id)) });
});

const predictionBody = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(20),
  bucket: z.enum(["0-5", "6-10", "11+"]),
});

matchesRouter.post("/:id/predictions", requireAuth, async (req, res) => {
  const body = predictionBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Invalid prediction" });
  const { innings, over, bucket } = body.data;

  await engine.exclusive(async (open) => {
    if (!open || open.innings !== innings || open.over !== over) {
      return res.status(423).json({ error: "Predictions for that over are locked" });
    }
    const { rows } = await pool.query(
      `INSERT INTO predictions (user_id, match_id, game, innings, over_no, bucket)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING
       RETURNING id, match_id AS "matchId", innings, over_no AS "over", bucket, points`,
      [res.locals.user.id, req.params.id, open.game, innings, over, bucket]);
    if (!rows[0]) return res.status(409).json({ error: "You already predicted this over" });
    res.status(201).json(rows[0]);
  });
});

matchesRouter.get("/:id/chat", async (req, res) => {
  const { rows } = await pool.query(
    `SELECT c.id, u.name, c.text FROM chat_messages c JOIN users u ON u.id = c.user_id
     WHERE c.match_id = $1 AND NOT c.blocked ORDER BY c.id DESC LIMIT 30`, [req.params.id]);
  res.json({ messages: rows.reverse() });
});

matchesRouter.post("/:id/chat", requireAuth, async (req, res) => {
  const body = z.object({ text: z.string().trim().min(1).max(200) }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Message must be 1 to 200 characters" });
  const { id: userId, name } = res.locals.user;

  const wait = waitSeconds(userId);
  if (wait) return res.status(429).set("Retry-After", String(wait)).json({ error: `Slow down. Try again in ${wait}s` });

  const { text } = body.data;
  const blocked = await moderate(text);
  const { rows } = await pool.query(
    "INSERT INTO chat_messages (user_id, match_id, text, blocked) VALUES ($1, $2, $3, $4) RETURNING id",
    [userId, req.params.id, text, blocked]);
  if (blocked) return res.status(422).json({ error: "Message blocked by moderation" });

  const message = { id: rows[0].id, name, text };
  engine.publish({ type: "chat", message });
  res.status(201).json(message);
});

matchesRouter.post("/:id/ask", rateLimit({ windowMs: 60_000, limit: 20 }), async (req, res) => {
  const body = z.object({ question: z.string().trim().min(1).max(200) }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Question must be 1 to 200 characters" });
  res.json({ answer: await askMatch(String(req.params.id), body.data.question) });
});

const simulateBody = z.object({
  action: z.enum(["start", "pause", "reset", "ball"]).default("ball"),
});

matchesRouter.post("/:id/simulate", requireAuth, requireRole("admin"), async (req, res) => {
  if (req.params.id !== "demo") return res.status(404).json({ error: "Unknown match" });
  const body = simulateBody.safeParse(req.body ?? {});
  if (!body.success) return res.status(400).json({ error: "Invalid action" });
  const { action } = body.data;

  if (action === "pause") await engine.setPaused(true);
  if (action === "start") await engine.setPaused(false);
  if (action === "reset") engine.reset();
  const ball = action === "ball" ? await engine.deliver() : undefined;
  res.json({ ok: true, paused: engine.paused, ball });
});
