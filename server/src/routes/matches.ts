// Everything under /api/matches. Names and paths follow the brief exactly.
import { Router, type Request, type Response } from "express";
import { requireAuth, requireRole } from "../auth";
import { z } from "zod";
import { pool } from "../db";
import { engine } from "../live/engine";
import { ballsSince } from "../live/store";

export const matchesRouter = Router();

// Placeholder until the feature is built in a later phase.
const notBuilt = (_req: Request, res: Response) =>
  res.status(501).json({ error: "Not implemented yet" });

matchesRouter.get("/", async (_req, res) => {
  const result = await pool.query(
    `SELECT id, team_a AS "teamA", team_b AS "teamB", status,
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

matchesRouter.get("/:id/leaderboard", notBuilt);
matchesRouter.post("/:id/predictions", requireAuth, notBuilt);
matchesRouter.post("/:id/chat", requireAuth, notBuilt);
matchesRouter.post("/:id/ask", notBuilt);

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
