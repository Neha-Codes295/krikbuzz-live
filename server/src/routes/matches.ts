// Everything under /api/matches. Names and paths follow the brief exactly.
import { Router, type Request, type Response } from "express";
import { requireAuth, requireRole } from "../auth";
import { pool } from "../db";

export const matchesRouter = Router();

// Placeholder until the feature is built in a later phase.
const notBuilt = (_req: Request, res: Response) =>
  res.status(501).json({ error: "Not implemented yet" });

matchesRouter.get("/", async (_req, res) => {
  const result = await pool.query(
    `SELECT id, team_a AS "teamA", team_b AS "teamB", status
     FROM matches ORDER BY created_at`,
  );
  res.json({ matches: result.rows });
});

matchesRouter.get("/:id/balls", async (req, res) => {
  const since = Number(req.query.since ?? 0);
  if (!Number.isInteger(since) || since < 0 || since > 2_147_483_647) {
    return res.status(400).json({ error: "since must be a whole number" });
  }
  const result = await pool.query(
    `SELECT seq, match_id AS "matchId", innings, over_no AS "over",
       ball_in_over AS "ballInOver", legal, batter, bowler,
       runs_bat AS "runsBat", extras, extra_type AS "extraType", wicket,
       dismissal, total_runs AS "totalRuns", total_wickets AS "totalWickets",
       legal_balls AS "legalBalls", created_at AS "createdAt"
     FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq`,
    [req.params.id, since],
  );
  res.json({ balls: result.rows });
});

matchesRouter.get("/:id/leaderboard", notBuilt);
matchesRouter.post("/:id/predictions", requireAuth, notBuilt);
matchesRouter.post("/:id/chat", requireAuth, notBuilt);
matchesRouter.post("/:id/ask", notBuilt);
matchesRouter.post("/:id/simulate", requireAuth, requireRole("admin"), notBuilt);
